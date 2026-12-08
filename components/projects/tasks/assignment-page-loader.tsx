"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { use } from "react"
import { TaskAssignmentList } from "./task-assignment-list"

interface AssignmentPageLoaderProps {
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
  task: TaskWithAssignmentsDTO
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * Unwraps the server's first-page promise inside the detail's Suspense
 * boundary, so the sheet can open before the query resolves.
 */
export function AssignmentPageLoader({
  assignmentPagePromise,
  task,
  onStatusChange,
}: AssignmentPageLoaderProps) {
  const assignmentPage = use(assignmentPagePromise)

  return (
    <TaskAssignmentList
      task={task}
      assignmentPage={assignmentPage}
      onStatusChange={onStatusChange}
    />
  )
}
