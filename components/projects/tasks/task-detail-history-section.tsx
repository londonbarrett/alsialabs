"use client"

import {
  HISTORY_PAGE_SIZE,
  type TaskAssignmentDTO,
  type TaskStatus,
  type TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { freshlyClosedRows, mergeClosedRows } from "@/lib/tasks/list"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { useProjectTasksActions } from "@/stores/project-tasks/use-project-tasks-actions"
import { useTranslations } from "next-intl"
import { useCallback, useEffect, useRef, useState } from "react"
import { TaskAssignmentRow } from "./task-assignment-row"

interface TaskDetailHistorySectionProps {
  task: TaskWithAssignmentsDTO
  /**
   * Every terminal row of the task as the store holds it. A zero-open
   * task renders these from first paint; on a mixed task they feed
   * open→terminal absorption while the task's old slim history stays
   * behind fetch.
   */
  storeTerminal: TaskAssignmentDTO[]
  /**
   * Ids of the task's currently-open rows — what the previous render
   * saw as open, so a row crossing into terminal here is recognized as
   * a fresh transition to absorb.
   */
  openIds: string[]
  historySignature: string
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

// Stable empty scope for mixed tasks (old closed history stays behind
// fetch only): fetchHistory keys off zeroOpenScope, so the empty case
// must keep its identity across renders.
const NO_CLOSED_SCOPE: TaskAssignmentDTO[] = []

/**
 * The list-based counterpart of `TaskHistoryPanel`: paginated closed
 * rows of a repeating task rendered as `<ul>`/`<li>` items with a
 * "Cargar más" button. Mirrors the table panel's absorption, dedupe,
 * sort, and stale-response-discard logic, but never uses `<table>`,
 * `<tr>`, `<td>`, or any `Table*` component.
 */
export function TaskDetailHistorySection({
  task,
  storeTerminal,
  openIds,
  historySignature,
  onStatusChange,
}: TaskDetailHistorySectionProps) {
  const t = useTranslations()
  const { projectId } = useProjectContextState()
  const { loadAssignmentHistory } = useProjectTasksActions()
  const [displayed, setDisplayed] = useState<TaskAssignmentDTO[]>([])
  const [prevOpenIds, setPrevOpenIds] = useState<ReadonlySet<string>>(
    () => new Set(openIds)
  )
  const [fetchedCount, setFetchedCount] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [seenSignature, setSeenSignature] = useState(historySignature)
  // The terminal-set signature as of the last committed render, synced
  // by the effect below: a fetch captures it at start and drops its
  // response if it no longer matches at resolve.
  const signatureRef = useRef(historySignature)

  // A terminal-row change means history membership moved: restart the
  // offset so the next page picks up the new row.
  if (seenSignature !== historySignature) {
    setSeenSignature(historySignature)
    setFetchedCount(0)
    setHasMore(true)
  }

  // What the closed region starts from besides fetched/absorbed rows:
  // a zero-open task's store rows render from first paint; a mixed
  // task starts empty so its old history arrives through fetch only.
  const zeroOpenScope =
    openIds.length === 0 ? storeTerminal : NO_CLOSED_SCOPE

  // Open→terminal absorption: the row is terminal in the store and was
  // open last render — copy it into displayed so the closed badge
  // renders at pend, in place, and keeps rendering after the spawn
  // commit drops the store row.
  const displayedIds = new Set(displayed.map((row) => row.id))
  const freshlyClosed = freshlyClosedRows(
    prevOpenIds,
    storeTerminal,
    displayedIds
  )
  if (freshlyClosed.length > 0) {
    setDisplayed((prev) => [...prev, ...freshlyClosed])
  }
  if (
    prevOpenIds.size !== openIds.length ||
    openIds.some((id) => !prevOpenIds.has(id))
  ) {
    setPrevOpenIds(new Set(openIds))
  }

  // Sync-only: align the ref with the signature this render committed.
  useEffect(() => {
    signatureRef.current = historySignature
  }, [historySignature])

  const fetchHistory = useCallback(
    async (offset: number): Promise<void> => {
      const startSignature = signatureRef.current
      try {
        const page = await loadAssignmentHistory(
          projectId,
          task.id,
          offset,
          HISTORY_PAGE_SIZE
        )
        // Stale-response discard.
        if (signatureRef.current !== startSignature) return
        if (!page) return
        setDisplayed((prev) => {
          const seen = new Set([
            ...zeroOpenScope.map((row) => row.id),
            ...prev.map((row) => row.id),
          ])
          return [
            ...prev,
            ...page.assignments.filter((row) => !seen.has(row.id)),
          ]
        })
        setFetchedCount(offset + HISTORY_PAGE_SIZE)
        setHasMore(page.hasMore)
      } catch {
        return
      }
    },
    [loadAssignmentHistory, projectId, task.id, zeroOpenScope]
  )

  const loadMore = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      await fetchHistory(fetchedCount)
    } finally {
      setLoading(false)
    }
  }, [fetchHistory, fetchedCount])

  const closed = mergeClosedRows(zeroOpenScope, displayed)

  return (
    <>
      {closed.length > 0 && (
        <ul className="divide-y rounded-md border">
          {closed.map((assignment) => (
            <TaskAssignmentRow
              key={assignment.id}
              task={task}
              assignment={assignment}
              onStatusChange={onStatusChange}
            />
          ))}
        </ul>
      )}
      {hasMore && (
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
