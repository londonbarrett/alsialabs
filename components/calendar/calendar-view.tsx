"use client"

import { getCalendarAssignments } from "@/actions/calendar"
import type {
  CalendarAssignmentDTO,
  CalendarTaskDTO,
} from "@/actions/calendar/schemas"
import { useLoadingIndicator } from "@/hooks/use-loading-indicator"
import type {
  CalendarLabels,
  CalendarVisibleRange,
} from "@/lib/calendar"
import { Calendar } from "@/lib/calendar"
import { paddedRange } from "@/lib/calendar/util/date"
import { buildCalendarEvents } from "@/lib/calendar/util/events"
import {
  buildProjectedAssignments,
  mergeCalendarAssignments,
} from "@/lib/calendar/util/projected"
import { toDateKey } from "@/lib/util/schedule"
import { useCallback, useMemo, useRef, useState } from "react"

export type CalendarViewProps = {
  labels: Partial<CalendarLabels>
  /** Task schedules loaded with the page; future occurrences project from these instantly. */
  tasks: CalendarTaskDTO[]
}

export function CalendarView({ labels, tasks }: CalendarViewProps) {
  const [assignments, setAssignments] = useState<
    CalendarAssignmentDTO[]
  >([])
  const [isFetching, setIsFetching] = useState(false)
  const [range, setRange] = useState(() => {
    // Match the server's one-day buffer (resolveCalendarRange): events whose
    // project-zone date differs from the host-zone date must not be filtered
    // out before the first fetch lands.
    const from = new Date()
    from.setHours(0, 0, 0, 0)
    from.setDate(from.getDate() - 91)
    const to = new Date()
    to.setDate(to.getDate() + 92)
    to.setHours(23, 59, 59, 999)
    return { from, to }
  })
  const lastRangeKey = useRef<string | null>(null)
  const requestId = useRef(0)
  const { start: startLoading, stop: stopLoading } =
    useLoadingIndicator()

  const handleVisibleRangeChange = useCallback(
    async (visible: CalendarVisibleRange) => {
      const padded = paddedRange(visible)
      setRange((current) =>
        current.from.getTime() === padded.from.getTime() &&
        current.to.getTime() === padded.to.getTime()
          ? current
          : padded
      )

      const key = `${toDateKey(padded.from)}|${toDateKey(padded.to)}`
      if (key === lastRangeKey.current) return
      const isFirstFetch = lastRangeKey.current === null
      lastRangeKey.current = key
      if (!isFirstFetch) setAssignments([])
      const id = ++requestId.current
      startLoading()
      setIsFetching(true)
      try {
        const result = await getCalendarAssignments({
          from: toDateKey(padded.from),
          to: toDateKey(padded.to),
        })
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

  return (
    <Calendar
      events={events}
      isPending={isFetching}
      labels={labels}
      onVisibleRangeChange={handleVisibleRangeChange}
    />
  )
}
