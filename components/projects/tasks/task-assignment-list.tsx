"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskDetailHistorySection } from "./task-detail-history-section"

interface TaskAssignmentListProps {
  task: TaskWithAssignmentsDTO
  assignmentPage: TaskAssignmentHistoryDTO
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
      onStatusChange={onStatusChange}
    />
  )
}
