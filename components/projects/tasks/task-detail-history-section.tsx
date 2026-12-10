"use client"

import {
  DETAIL_PAGE_SIZE,
  type TaskAssignmentDTO,
  type TaskAssignmentHistoryDTO,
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

type TaskDetailHistorySectionProps = {
  task: TaskWithAssignmentsDTO
  /** First page, loaded by the detail route's server component. A client-only
   * host may omit it — the list then fetches page 0 on mount. */
  assignmentPage?: TaskAssignmentHistoryDTO
  /** Sorted ids of the store's rows; a membership change restarts paging. */
  historySignature: string
  /** Spending view: the query omits open rows, so only terminal ones show. */
  terminalOnly?: boolean
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/** Occurrence date, newest first; rows without a date go last. */
function byDateDesc(
  a: TaskAssignmentDTO,
  b: TaskAssignmentDTO
): number {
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
 * The task detail's assignment list: the first 20 rows (open and closed)
 * arrive pre-loaded from the route's server component, with "Cargar más"
 * walking back through older pages. Open rows are pinned to the top; every
 * other row follows by occurrence date, newest first. Store rows win by id
 * so optimistic status changes show immediately, and a page whose
 * membership changed while in flight is discarded.
 */
export function TaskDetailHistorySection({
  task,
  assignmentPage,
  historySignature,
  terminalOnly = false,
  onStatusChange,
}: TaskDetailHistorySectionProps) {
  const t = useTranslations()
  const { projectId } = useProjectContextState()
  const { loadAssignmentHistory } = useProjectTasksActions()
  const [displayed, setDisplayed] = useState<TaskAssignmentDTO[]>(
    () => assignmentPage?.assignments ?? []
  )
  const [visibleCount, setVisibleCount] = useState(DETAIL_PAGE_SIZE)
  const [fetchedCount, setFetchedCount] = useState(
    assignmentPage ? DETAIL_PAGE_SIZE : 0
  )
  const [hasMore, setHasMore] = useState(
    assignmentPage?.hasMore ?? true
  )
  const [loading, setLoading] = useState(false)
  const [seenSignature, setSeenSignature] = useState(historySignature)
  const signatureRef = useRef(historySignature)
  // Saved cost/note for rows whose store copy may lag or be absent. A
  // refetch must never replace them with a page fetched before the save.
  const savedOverridesRef = useRef<
    Map<string, Pick<TaskAssignmentDTO, "cost" | "comment">>
  >(new Map())
  const withSaved = useCallback((rows: TaskAssignmentDTO[]) => {
    const overrides = savedOverridesRef.current
    return rows.map((row) => {
      const saved = overrides.get(row.id)
      return saved ? { ...row, ...saved } : row
    })
  }, [])

  // Ids already copied out of the store into displayed on a close.
  const [absorbedIds, setAbsorbedIds] = useState<ReadonlySet<string>>(
    () => new Set()
  )
  // The route already did this fetch when it supplied a page. A client-only
  // host has no seed, so its mount effect fetches from offset 0 instead.
  const seededRef = useRef(Boolean(assignmentPage))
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
          !terminalOnly
        )
        // Stale-response discard: membership moved while this was in flight.
        if (signatureRef.current !== startSignature) return
        if (!page) return
        setDisplayed((prev) => {
          const seen = new Set(prev.map((row) => row.id))
          return [
            ...prev,
            ...withSaved(page.assignments).filter(
              (row) => !seen.has(row.id)
            ),
          ]
        })
        setFetchedCount(offset + DETAIL_PAGE_SIZE)
        setHasMore(page.hasMore)
      } catch {
        return
      }
    },
    [loadAssignmentHistory, projectId, task.id, terminalOnly, withSaved]
  )

  // The first page comes from the server. Skip the mount fetch; only a
  // later membership change re-fetches from offset 0. setState only in the
  // async continuation, after the await, so the effect body itself never
  // writes state synchronously.
  useEffect(() => {
    if (seededRef.current) {
      seededRef.current = false
      return
    }
    const startSignature = signatureRef.current
    let cancelled = false
    void (async () => {
      try {
        const page = await loadAssignmentHistory(
          projectId,
          task.id,
          0,
          DETAIL_PAGE_SIZE,
          !terminalOnly
        )
        if (
          cancelled ||
          signatureRef.current !== startSignature ||
          !page
        ) {
          return
        }
        setDisplayed(withSaved(page.assignments))
        setFetchedCount(DETAIL_PAGE_SIZE)
        setHasMore(page.hasMore)
      } catch {
        return
      }
    })()
    return () => {
      cancelled = true
    }
  }, [
    loadAssignmentHistory,
    projectId,
    task.id,
    historySignature,
    terminalOnly,
    withSaved,
  ])

  // Open→terminal absorption: a row that was open last render and is
  // terminal in the store now replaces its older copy in displayed (the
  // server seed still holds it as open) before the spawn commit drops it
  // from the store. A failed or still-in-flight history fetch must not
  // hide the row the user just closed.
  const storeOpenIds = task.assignments
    .filter(isOpenAssignment)
    .map((row) => row.id)
  const freshlyClosed = task.assignments.filter(
    (row) => !isOpenAssignment(row) && prevOpenIds.has(row.id)
  )
  const toAbsorb = freshlyClosed.filter(
    (row) => !absorbedIds.has(row.id)
  )
  if (toAbsorb.length > 0) {
    setAbsorbedIds(
      (prev) => new Set([...prev, ...toAbsorb.map((row) => row.id)])
    )
    const absorbedById = new Map(toAbsorb.map((row) => [row.id, row]))
    setDisplayed((prev) => [
      ...prev.map((row) => absorbedById.get(row.id) ?? row),
      ...toAbsorb.filter(
        (row) => !prev.some((item) => item.id === row.id)
      ),
    ])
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
  const closed = merged
    .filter((row) => !isOpenAssignment(row))
    .sort(byDateDesc)
  const rows = terminalOnly ? closed : [...open, ...closed]
  const visible = rows.slice(0, visibleCount)

  // A fetched history row is not in the store, so the store's optimistic
  // details action cannot update it. Apply the saved values to the pager
  // copy as well, giving the same immediate feedback as a store-backed row.
  const handleSaved = useCallback(
    (saved: Pick<TaskAssignmentDTO, "id" | "cost" | "comment">) => {
      savedOverridesRef.current.set(saved.id, {
        cost: saved.cost,
        comment: saved.comment,
      })
      // Never replace the whole row: a simultaneous status commit may
      // already have made it terminal.
      setDisplayed((prev) =>
        prev.map((row) =>
          row.id === saved.id
            ? { ...row, cost: saved.cost, comment: saved.comment }
            : row
        )
      )
    },
    []
  )

  const loadMore = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      // A row already in memory is not a new page: fetch the next one
      // first, then widen the window for both the fetched and the loaded
      // rows. Otherwise one extra store row can consume a whole click.
      if (hasMore) await fetchPage(fetchedCount)
      setVisibleCount((count) => count + DETAIL_PAGE_SIZE)
    } finally {
      setLoading(false)
    }
  }, [fetchPage, fetchedCount, hasMore])

  return (
    <>
      {visible.length > 0 && (
        <ul className="divide-y rounded-md border">
          {visible.map((assignment) => (
            <TaskAssignmentRow
              key={assignment.id}
              task={task}
              assignment={assignment}
              onSaved={handleSaved}
              onStatusChange={onStatusChange}
            />
          ))}
        </ul>
      )}
      {(rows.length > visibleCount || hasMore) && (
        <div className="flex justify-center pt-5 pb-2">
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
