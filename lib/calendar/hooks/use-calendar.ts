import { useMemo, useState } from "react"
import type { CalendarView } from "../types"
import {
  addDays,
  addWeeks,
  monthGridRange,
  startOfWeek,
} from "../util/date"

export type UseCalendarOptions = {
  initialView?: CalendarView
  initialDate?: Date
  weekStartsOn?: number
}

/**
 * Holds the view and anchor initialized from the URL. Navigation itself is
 * performed by the toolbar links, so the URL is the single source of truth
 * and no local navigation handlers are needed.
 */
export function useCalendar({
  initialView = "month",
  initialDate,
  weekStartsOn = 0,
}: UseCalendarOptions = {}) {
  const [view] = useState<CalendarView>(initialView)
  const [anchor] = useState<Date>(initialDate ?? new Date())

  const range = useMemo(() => {
    if (view === "day") {
      const start = addDays(anchor, 0)
      start.setHours(0, 0, 0, 0)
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
  }, [view, anchor, weekStartsOn])

  return { view, anchor, range }
}
