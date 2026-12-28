"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskStatus,
} from "@/actions/tasks/schemas"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { useProjectTasksActions } from "@/stores/project-tasks/use-project-tasks-actions"
import { useProjectTasksState } from "@/stores/project-tasks/use-project-tasks-state"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { TaskDetailPanel } from "./task-detail-panel"

type TaskDetailRouteProps = {
  taskId: string
  /** First assignment page, still loading on the server. */
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
}

/**
 * The route-driven task detail, shared by the full route page (direct
 * load and reload) and the intercepted `@modal` slot (soft navigation).
 * The route is the only selection state: the task is looked up in the
 * shared store by id, and an id that no longer resolves — an unknown deep
 * link or a task deleted while the detail was open — redirects to the
 * project root with `replace` so back never returns to the dead URL.
 *
 * Next keeps a parallel slot's last content on soft navigation, so after
 * closing (a push to the project root) this component stays mounted in the
 * slot while the URL no longer names its task. Visibility derives from the
 * live pathname and is passed as `open`. The sheet mounts closed and opens
 * on the next commit: Base UI skips `data-starting-style` for a Dialog that
 * is already open on its first render, so starting closed is what makes the
 * entrance animation play too.
 */
export function TaskDetailRoute({
  taskId,
  assignmentPagePromise,
}: TaskDetailRouteProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { projectId } = useProjectContextState()
  const { tasks } = useProjectTasksState()
  const { updateAssignmentStatus } = useProjectTasksActions()
  const task = tasks.find((item) => item.id === taskId)
  const projectHref = `/app/proyectos/${projectId}`
  const isActive = pathname === `${projectHref}/tasks/${taskId}`
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (isActive && !task) router.replace(projectHref)
  }, [isActive, task, router, projectHref])

  useEffect(() => {
    // One frame closed lets Base UI see a false -> true transition and play
    // the entrance animation; deferring also keeps state updates out of the
    // effect body.
    const frame = requestAnimationFrame(() => {
      setOpen(isActive && Boolean(task))
    })
    return () => cancelAnimationFrame(frame)
  }, [isActive, task])

  const closeDetail = useCallback(() => {
    router.push(projectHref)
  }, [router, projectHref])

  const handleStatusChange = useCallback(
    (changedTaskId: string, assignmentId: string, status: TaskStatus) =>
      updateAssignmentStatus(projectId, changedTaskId, assignmentId, status),
    [projectId, updateAssignmentStatus]
  )

  if (!task) return null

  return (
    <TaskDetailPanel
      key={taskId}
      open={open}
      task={task}
      assignmentPagePromise={assignmentPagePromise}
      onClose={closeDetail}
      onStatusChange={handleStatusChange}
    />
  )
}