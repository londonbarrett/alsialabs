"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskAssignmentList } from "@/components/projects/tasks/task-assignment-list"
import { use } from "react"

type ExpenseAssignmentPageLoaderProps = {
  task: TaskWithAssignmentsDTO
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
}

// The spending list never changes status: every row it loads is terminal.
const NO_STATUS_CHANGE = () => {}

/**
 * Unwraps the server's first-page promise inside the panel's Suspense
 * boundary, then hands it to the same item list the tasks tab uses.
 */
export function ExpenseAssignmentPageLoader({
  task,
  assignmentPagePromise,
}: ExpenseAssignmentPageLoaderProps) {
  const assignmentPage = use(assignmentPagePromise)

  return (
    <TaskAssignmentList
      task={task}
      assignmentPage={assignmentPage}
      terminalOnly
      onStatusChange={NO_STATUS_CHANGE}
    />
  )
}
