"use client"

import type { TaskAssignmentHistoryDTO } from "@/actions/tasks/schemas"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { useProjectTasksState } from "@/stores/project-tasks/use-project-tasks-state"
import { usePathname, useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { ExpenseAssignmentsPanel } from "./expense-assignments-panel"

type ExpenseAssignmentsRouteProps = {
  taskId: string
  /** First closed-assignment page, still loading on the server. */
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
}

/**
 * The route-driven spending panel, shared by the full gastos detail route
 * and the intercepted modal slot. The URL is the only selection state, so
 * back/forward and direct links work exactly as on the tasks tab.
 */
export function ExpenseAssignmentsRoute({
  taskId,
  assignmentPagePromise,
}: ExpenseAssignmentsRouteProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { projectId } = useProjectContextState()
  const { tasks } = useProjectTasksState()
  const task = tasks.find((item) => item.id === taskId)
  const expensesHref = `/app/proyectos/${projectId}/gastos`
  const isActive = pathname === `${expensesHref}/${taskId}`
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (isActive && !task) router.replace(expensesHref)
  }, [isActive, task, router, expensesHref])

  // One frame closed lets Base UI see a false -> true transition and play
  // the entrance animation.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setOpen(isActive && Boolean(task))
    })
    return () => cancelAnimationFrame(frame)
  }, [isActive, task])

  const closePanel = useCallback(() => {
    router.push(expensesHref)
  }, [router, expensesHref])

  if (!task) return null

  return (
    <ExpenseAssignmentsPanel
      key={taskId}
      open={open}
      task={task}
      assignmentPagePromise={assignmentPagePromise}
      onClose={closePanel}
    />
  )
}
