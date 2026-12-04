"use client"

import type {
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskDetailHistorySection } from "./task-detail-history-section"

interface TaskAssignmentListProps {
  task: TaskWithAssignmentsDTO
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * The task's occurrences as a list, never a table. Repeating and
 * non-repeating tasks share one pager: the most recent 20 assignments,
 * open and closed, with open rows at the top and the rest by date.
 */
export function TaskAssignmentList({
  task,
  onStatusChange,
}: TaskAssignmentListProps) {
  const historySignature = task.assignments
    .map((assignment) => assignment.id)
    .sort()
    .join(",")

  return (
    <TaskDetailHistorySection
      task={task}
      historySignature={historySignature}
      onStatusChange={onStatusChange}
    />
  )
}
