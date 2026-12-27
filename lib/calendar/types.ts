import type { CalendarEventMeta } from "@/lib/types"

export type CalendarView = "month" | "week" | "day"

export type CalendarEvent = {
  id: string
  title: string
  start: Date
  end: Date
  allDay?: boolean
  /** CSS color used to tint the event. Falls back to the brand color. */
  color?: string
  description?: string
  /** Optional app-level metadata carried through to click handlers. */
  meta?: CalendarEventMeta
}

export type CalendarLabels = {
  today: string
  month: string
  week: string
  day: string
  moreEvents: string
  allDay: string
}

export type CalendarProps = {
  events: CalendarEvent[]
  initialView?: CalendarView
  initialDate?: Date
  /** First day of the week: 0 = Sunday, 1 = Monday, ... 6 = Saturday. */
  weekStartsOn?: number
  /** Pixel height of one hour in the time grid. Defaults to 64. */
  hourHeight?: number
  /** Hour the time grid is scrolled to by default (0-23). Defaults to 8. */
  startHour?: number
  /** Max event chips rendered per day in month view. Defaults to 3. */
  maxMonthEvents?: number
  /** Shows a spinner next to the period title while data is loading. */
  isPending?: boolean
  labels?: Partial<CalendarLabels>
  onDateClick?: (date: Date) => void
  onEventClick?: (event: CalendarEvent) => void
  /** Fired whenever the visible date range changes via navigation or view switch. */
  onVisibleRangeChange?: (range: CalendarVisibleRange) => void
  /** Href of every toolbar control; navigation always happens through links. */
  navLinks: CalendarNavLinks
  /** Href of the day view for a month cell's date. */
  dayHref: (date: Date) => string
  className?: string
}

export type CalendarNavLinks = {
  today: string
  prev: string
  next: string
  views: Record<CalendarView, string>
}

export type CalendarVisibleRange = {
  start: Date
  end: Date
}

export type GridEventPosition = {
  event: CalendarEvent
  /** Pixel offset from the top of the day column. */
  top: number
  /** Pixel height of the event block. */
  height: number
  /** Percentage width within the day column. */
  width: number
  /** Percentage left offset within the day column. */
  left: number
  zIndex: number
}
