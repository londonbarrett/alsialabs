"use client"

import { getFirstDayOfWeek } from "@/lib/calendar/util/date"
import {
  calendarNavLinks,
  parseCalendarUrl,
  type CalendarNavLinks,
  type CalendarUrlState,
} from "@/lib/calendar/util/url"
import { useLocale } from "next-intl"
import { useSearchParams } from "next/navigation"
import { useMemo } from "react"

/**
 * Reads the URL as the single source of truth for the calendar's view and
 * period, and builds the href of every toolbar control from it. Reading
 * `useSearchParams` on the client keeps link navigation from remounting the
 * view, so the upfront task schedules stay loaded and future occurrences
 * keep projecting instantly.
 */
export function useCalendarUrl(now?: Date): {
  state: CalendarUrlState
  navLinks: CalendarNavLinks
} {
  const params = useSearchParams()
  const locale = useLocale()

  return useMemo(() => {
    const query = {
      view: params.getAll("view"),
      from: params.getAll("from"),
      to: params.getAll("to"),
    }
    const weekStartsOn = getFirstDayOfWeek(locale)
    const current = now ?? new Date()
    const state = parseCalendarUrl(query, current, weekStartsOn)
    return {
      state,
      navLinks: calendarNavLinks(state, current, weekStartsOn),
    }
  }, [params, locale, now])
}
