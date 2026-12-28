import type { CalendarView, CalendarVisibleRange } from "../types"
import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  monthGridRange,
  startOfDay,
  startOfWeek,
} from "./date"
import { parseISODate } from "@/lib/util/schedule"

/**
 * URL-driven calendar state. `from` and `to` are the exact `YYYY-MM-DD` keys
 * sent to `getCalendarAssignments` — the inclusive days of the rendered
 * grid — so copying the URL restores the same fetched range and the same
 * client-side projected occurrences.
 */

export type CalendarUrlState = {
  view: CalendarView
  from: string
  to: string
}

export type CalendarUrlQuery = Record<string, string | string[] | undefined>

export type CalendarNavLinks = {
  today: string
  prev: string
  next: string
  views: Record<CalendarView, string>
}

const BASE_PATH = "/app/calendario"
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/
const VIEWS: CalendarView[] = ["month", "week", "day"]
const DAY_MS = 86_400_000

function keyToMs(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number)
  return Date.UTC(year, month - 1, day)
}

/**
 * The anchor date represented by a URL range. For a month, the grid starts
 * in a preceding month (e.g. Nov 29 for December), so the midpoint of the
 * range is used to recover which month the URL actually refers to. Week and
 * day ranges start on their anchor day.
 */
function anchorFromKeys(
  view: CalendarView,
  from: string,
  to: string
): Date {
  const start = parseDateKey(from)
  if (!start) return new Date()
  if (view !== "month") return start
  const days = Math.round((keyToMs(to) - keyToMs(from)) / DAY_MS)
  const midpoint = addDays(start, Math.floor(days / 2))
  return new Date(midpoint.getFullYear(), midpoint.getMonth(), 1)
}

/** Full-day `Date` window for inclusive URL keys, used to filter events. */
export function inclusiveRangeFromKeys(
  from: string,
  to: string
): { from: Date; to: Date } {
  return { from: startOfDay(parseISODate(from)), to: endOfDay(parseISODate(to)) }
}

/** The anchor date of the calendar state parsed from the URL. */
export function anchorFromUrl(
  state: CalendarUrlState,
  now: Date = new Date()
): Date {
  return visibleRangeFromUrl(state.from, state.to)
    ? anchorFromKeys(state.view, state.from, state.to)
    : now
}
function pad(value: number): string {
  return `${value}`.padStart(2, "0")
}

/** Local-time inverse of `toDateKey`, shared with the portable date utils. */
function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}`
}

function parseDateKey(value: string): Date | null {
  if (!DATE_KEY.test(value)) return null
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(year, month - 1, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null
  }
  return date
}

function firstString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function isView(value: string | undefined): value is CalendarView {
  return VIEWS.includes(value as CalendarView)
}

/** The visible period for a view, anchored on `anchor`. */
export function visibleRangeForView(
  view: CalendarView,
  anchor: Date,
  weekStartsOn = 0
): CalendarVisibleRange {
  if (view === "day") {
    const start = startOfDay(anchor)
    return { start, end: addDays(start, 1) }
  }
  if (view === "week") {
    const start = startOfWeek(anchor, weekStartsOn)
    return { start, end: addWeeks(start, 1) }
  }
  return monthGridRange(
    anchor.getFullYear(),
    anchor.getMonth(),
    weekStartsOn
  )
}

/** The exact inclusive `from`/`to` date keys used to fetch a visible range. */
export function rangeToUrlKeys(range: CalendarVisibleRange): {
  from: string
  to: string
} {
  return {
    from: toDateKey(range.start),
    to: toDateKey(addDays(range.end, -1)),
  }
}

/** Recover the visible (exclusive-end) range from the inclusive URL keys. */
export function visibleRangeFromUrl(
  from: string,
  to: string
): CalendarVisibleRange | null {
  const fromDate = parseDateKey(from)
  const toDate = parseDateKey(to)
  if (!fromDate || !toDate || toDate.getTime() < fromDate.getTime()) {
    return null
  }
  return { start: fromDate, end: addDays(toDate, 1) }
}

/** Canonical URL state for a view and anchor date. */
export function calendarUrlState(
  view: CalendarView,
  anchor: Date,
  weekStartsOn = 0
): CalendarUrlState {
  return {
    view,
    ...rangeToUrlKeys(visibleRangeForView(view, anchor, weekStartsOn)),
  }
}

/**
 * Parse Next.js search params into canonical calendar URL state. Defaults to
 * `view=month` and today's period; valid date keys are normalized to the
 * visible period of their view so links and the rendered calendar always agree.
 */
export function parseCalendarUrl(
  query: CalendarUrlQuery,
  now: Date = new Date(),
  weekStartsOn = 0
): CalendarUrlState {
  const rawView = firstString(query.view)
  const view: CalendarView = isView(rawView) ? rawView : "month"
  const from = firstString(query.from)
  const to = firstString(query.to)
  const anchor =
    from && to && visibleRangeFromUrl(from, to)
      ? anchorFromKeys(view, from, to)
      : now
  return calendarUrlState(view, anchor, weekStartsOn)
}

export function calendarUrlHref(state: CalendarUrlState): string {
  return `${BASE_PATH}?view=${state.view}&from=${state.from}&to=${state.to}`
}

/** Href of the day view for a single calendar date. */
export function dayViewHref(date: Date): string {
  return calendarUrlHref(calendarUrlState("day", date))
}

/** Href for each toolbar control, preserving the other URL state as needed. */
export function calendarNavLinks(
  state: CalendarUrlState,
  now: Date = new Date(),
  weekStartsOn = 0
): CalendarNavLinks {
  const anchor = anchorFromUrl(state, now)
  const step = (direction: -1 | 1): Date => {
    if (state.view === "day") return addDays(anchor, direction)
    if (state.view === "week") return addWeeks(anchor, direction)
    return addMonths(anchor, direction)
  }
  // When today is on screen, switching views keeps today in the new view
  // rather than landing on the month's first day or the week's first day.
  const todayKey = toDateKey(now)
  const viewAnchor =
    todayKey >= state.from && todayKey <= state.to ? now : anchor
  return {
    today: calendarUrlHref(calendarUrlState(state.view, now, weekStartsOn)),
    prev: calendarUrlHref(calendarUrlState(state.view, step(-1), weekStartsOn)),
    next: calendarUrlHref(calendarUrlState(state.view, step(1), weekStartsOn)),
    views: {
      month: calendarUrlHref(
        calendarUrlState("month", viewAnchor, weekStartsOn)
      ),
      week: calendarUrlHref(
        calendarUrlState("week", viewAnchor, weekStartsOn)
      ),
      day: calendarUrlHref(calendarUrlState("day", viewAnchor, weekStartsOn)),
    },
  }
}
