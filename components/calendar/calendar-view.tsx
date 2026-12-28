"use client"

import { getCalendarAssignments } from "@/actions/calendar"
import type {
  CalendarAssignmentDTO,
  CalendarTaskDTO,
} from "@/actions/calendar/schemas"
import { useLoadingIndicator } from "@/hooks/use-loading-indicator"
import type { CalendarLabels, CalendarVisibleRange } from "@/lib/calendar"
import { Calendar } from "@/lib/calendar"
import { addDays } from "@/lib/calendar/util/date"
import { buildCalendarEvents } from "@/lib/calendar/util/events"
import {
  buildProjectedAssignments,
  mergeCalendarAssignments,
} from "@/lib/calendar/util/projected"
import {
  anchorFromUrl,
  dayViewHref,
  inclusiveRangeFromKeys,
} from "@/lib/calendar/util/url"
import { endOfDay, startOfDay, toDateKey } from "@/lib/util/schedule"
import { useCallback, useMemo, useRef, useState } from "react"
import { useCalendarUrl } from "./use-calendar-url"

export type CalendarViewProps = {
  labels: Partial<CalendarLabels>
  /** Task schedules loaded once with the page. */
  tasks: CalendarTaskDTO[]
}

export function CalendarView({ labels, tasks }: CalendarViewProps) {
  const { state, navLinks } = useCalendarUrl()
  const [assignments, setAssignments] = useState<
    CalendarAssignmentDTO[]
  >([])
  const [isFetching, setIsFetching] = useState(false)
  const [range, setRange] = useState(() =>
    inclusiveRangeFromKeys(state.from, state.to)
  )
  const lastRangeKey = useRef<string | null>(null)
  const requestId = useRef(0)
  const { start: startLoading, stop: stopLoading } =
    useLoadingIndicator()

  const handleVisibleRangeChange = useCallback(
    async (visible: CalendarVisibleRange) => {
      const lastDay = addDays(visible.end, -1)
      setRange((current) =>
        current.from.getTime() === visible.start.getTime() &&
        current.to.getDate() === lastDay.getDate() &&
        current.to.getMonth() === lastDay.getMonth() &&
        current.to.getFullYear() === lastDay.getFullYear()
          ? current
          : { from: startOfDay(visible.start), to: endOfDay(lastDay) }
      )

      const from = toDateKey(visible.start)
      const to = toDateKey(lastDay)
      const key = `${from}|${to}`
      if (key === lastRangeKey.current) return
      const isFirstFetch = lastRangeKey.current === null
      lastRangeKey.current = key
      if (!isFirstFetch) setAssignments([])
      const id = ++requestId.current
      startLoading()
      setIsFetching(true)
      try {
        const result = await getCalendarAssignments({ from, to })
        if (requestId.current !== id) return
        setAssignments(result.data ?? [])
      } finally {
        stopLoading()
        if (requestId.current === id) setIsFetching(false)
      }
    },
    [startLoading, stopLoading]
  )

  const events = useMemo(() => {
    // Projected from the upfront schedules synchronously, so navigating
    // periods shows future assignments instantly; the fetched real
    // assignments merge in (and win duplicates) when they land.
    const projected = buildProjectedAssignments(
      tasks,
      range.from,
      range.to
    )
    const merged = mergeCalendarAssignments(assignments, projected)
    return buildCalendarEvents(merged, range.from, range.to)
  }, [assignments, tasks, range])

  const anchor = useMemo(
    () => anchorFromUrl(state),
    [state]
  )

  return (
    <Calendar
      key={`${state.view}|${state.from}|${state.to}`}
      events={events}
      initialView={state.view}
      initialDate={anchor}
      isPending={isFetching}
      labels={labels}
      navLinks={navLinks}
      dayHref={dayViewHref}
      onVisibleRangeChange={handleVisibleRangeChange}
    />
  )
}
