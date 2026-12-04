"use client"

import {
  DETAIL_PAGE_SIZE,
  type TaskAssignmentDTO,
  type TaskStatus,
  type TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { isOpenAssignment } from "@/lib/tasks/filter"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { useProjectTasksActions } from "@/stores/project-tasks/use-project-tasks-actions"
import { useTranslations } from "next-intl"
import { useCallback, useEffect, useRef, useState } from "react"
import { TaskAssignmentRow } from "./task-assignment-row"

interface TaskDetailHistorySectionProps {
  task: TaskWithAssignmentsDTO
  /** Sorted ids of the store's rows; a membership change restarts paging. */
  historySignature: string
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/** Occurrence date, newest first; rows without a date go last. */
function byDateDesc(a: TaskAssignmentDTO, b: TaskAssignmentDTO): number {
  const time = (row: TaskAssignmentDTO): number => {
    if (!row.startDate) return Number.NEGATIVE_INFINITY
    const value =
      row.startDate instanceof Date
        ? row.startDate.getTime()
        : Date.parse(row.startDate)
    return Number.isNaN(value) ? Number.NEGATIVE_INFINITY : value
  }
  return time(b) - time(a)
}

/**
 * The task detail's assignment list: the most recent 20 rows (open and
 * closed) arrive in one page, with "Cargar más" walking back through older
 * pages. Open rows are pinned to the top; every other row follows by
 * occurrence date, newest first. Store rows win by id so optimistic status
 * changes show immediately, and a page whose membership changed while in
 * flight is discarded.
 */
export function TaskDetailHistorySection({
  task,
  historySignature,
  onStatusChange,
}: TaskDetailHistorySectionProps) {
  const t = useTranslations()
  const { projectId } = useProjectContextState()
  const { loadAssignmentHistory } = useProjectTasksActions()
  const [displayed, setDisplayed] = useState<TaskAssignmentDTO[]>([])
  const [visibleCount, setVisibleCount] = useState(DETAIL_PAGE_SIZE)
  const [fetchedCount, setFetchedCount] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [seenSignature, setSeenSignature] = useState(historySignature)
  const signatureRef = useRef(historySignature)
  const [prevOpenIds, setPrevOpenIds] = useState<ReadonlySet<string>>(
    () => new Set()
  )

  // A membership change (a spawn, a reopen) makes the accumulated pages
  // stale: restart the offset, but keep displayed rows so a just-closed
  // occurrence absorbed below never disappears on the spawn commit.
  if (seenSignature !== historySignature) {
    setSeenSignature(historySignature)
    setFetchedCount(0)
    setHasMore(true)
  }

  useEffect(() => {
    signatureRef.current = historySignature
  }, [historySignature])

  const fetchPage = useCallback(
    async (offset: number): Promise<void> => {
      const startSignature = signatureRef.current
      try {
        const page = await loadAssignmentHistory(
          projectId,
          task.id,
          offset,
          DETAIL_PAGE_SIZE,
          true
        )
        // Stale-response discard: membership moved while this was in flight.
        if (signatureRef.current !== startSignature) return
        if (!page) return
        setDisplayed((prev) => {
          const seen = new Set(prev.map((row) => row.id))
          return [...prev, ...page.assignments.filter((row) => !seen.has(row.id))]
        })
        setFetchedCount(offset + DETAIL_PAGE_SIZE)
        setHasMore(page.hasMore)
      } catch {
        return
      }
    },
    [loadAssignmentHistory, projectId, task.id]
  )

  // First page on open (and after a membership change). setState only in
  // the async continuation, after the await, so the effect body itself
  // never writes state synchronously.
  useEffect(() => {
    const startSignature = signatureRef.current
    let cancelled = false
    void (async () => {
      try {
        const page = await loadAssignmentHistory(
          projectId,
          task.id,
          0,
          DETAIL_PAGE_SIZE,
          true
        )
        if (cancelled || signatureRef.current !== startSignature || !page) {
          return
        }
        setDisplayed(page.assignments)
        setFetchedCount(DETAIL_PAGE_SIZE)
        setHasMore(page.hasMore)
      } catch {
        return
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadAssignmentHistory, projectId, task.id, historySignature])

  // Open→terminal absorption: a row that was open last render and is
  // terminal in the store now is copied into displayed before the spawn
  // commit drops it from the store. A failed or still-in-flight history
  // fetch must not hide the row the user just closed.
  const storeOpenIds = task.assignments
    .filter(isOpenAssignment)
    .map((row) => row.id)
  const displayedIds = new Set(displayed.map((row) => row.id))
  const freshlyClosed = task.assignments.filter(
    (row) =>
      !isOpenAssignment(row) &&
      prevOpenIds.has(row.id) &&
      !displayedIds.has(row.id)
  )
  if (freshlyClosed.length > 0) {
    setDisplayed((prev) => [...prev, ...freshlyClosed])
  }
  if (
    prevOpenIds.size !== storeOpenIds.length ||
    storeOpenIds.some((id) => !prevOpenIds.has(id))
  ) {
    setPrevOpenIds(new Set(storeOpenIds))
  }

  // The store is the optimistic truth for the rows it holds: overlay it on
  // the fetched pages by id, then keep store-only rows (a just-created
  // occurrence) so a pending change never waits for a round trip. A Map
  // also guarantees unique keys when a fetch and a spawn overlap.
  const byId = new Map<string, TaskAssignmentDTO>()
  for (const row of displayed) byId.set(row.id, row)
  for (const row of task.assignments) byId.set(row.id, row)
  const merged = [...byId.values()]

  const open = merged.filter(isOpenAssignment).sort(byDateDesc)
  const closed = merged.filter((row) => !isOpenAssignment(row)).sort(byDateDesc)
  const rows = [...open, ...closed]
  const visible = rows.slice(0, visibleCount)

  const loadMore = useCallback(async (): Promise<void> => {
    if (rows.length > visibleCount) {
      setVisibleCount(visibleCount + DETAIL_PAGE_SIZE)
      return
    }
    setLoading(true)
    try {
      await fetchPage(fetchedCount)
      setVisibleCount(visibleCount + DETAIL_PAGE_SIZE)
    } finally {
      setLoading(false)
    }
  }, [fetchPage, fetchedCount, rows.length, visibleCount])

  return (
    <>
      {visible.length > 0 && (
        <ul className="divide-y rounded-md border">
          {visible.map((assignment) => (
            <TaskAssignmentRow
              key={assignment.id}
              task={task}
              assignment={assignment}
              onStatusChange={onStatusChange}
            />
          ))}
        </ul>
      )}
      {(rows.length > visibleCount || hasMore) && (
        <div className="flex justify-center py-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={loadMore}
            className="gap-2"
          >
            {loading && <Spinner />}
            {t("common.loadMore")}
          </Button>
        </div>
      )}
    </>
  )
}
