"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskDetailHistorySection } from "./task-detail-history-section"

type TaskAssignmentListProps = {
  task: TaskWithAssignmentsDTO
  /** Omit for a client-only host; the list then fetches its first page. */
  assignmentPage?: TaskAssignmentHistoryDTO
  /** Spending view: the query omits open rows, so only terminal ones show. */
  terminalOnly?: boolean
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * The task's occurrences as a list, never a table. Repeating and
 * non-repeating tasks share one pager, seeded with the first page the
 * detail route loaded on the server.
 */
export function TaskAssignmentList({
  task,
  assignmentPage,
  terminalOnly = false,
  onStatusChange,
}: TaskAssignmentListProps) {
  const historySignature = task.assignments
    .map((assignment) => assignment.id)
    .sort()
    .join(",")

  return (
    <TaskDetailHistorySection
      task={task}
      assignmentPage={assignmentPage}
      historySignature={historySignature}
      terminalOnly={terminalOnly}
      onStatusChange={onStatusChange}
    />
  )
}
