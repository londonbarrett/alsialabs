"use client"

import type {
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { sortAssignments } from "@/lib/tasks/assignments"
import { isOpenAssignment } from "@/lib/tasks/filter"
import { visibleAssignments } from "@/lib/tasks/list"
import { isTerminalStatus } from "@/lib/util/project-roles"
import { TaskAssignmentRow } from "./task-assignment-row"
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
 * The task's occurrences as a list, never a table. Non-repeating tasks
 * show every store row (open first, then closed badges); repeating tasks
 * show open occurrences followed by a list-based history section with
 * "Cargar más" pagination for older closed rows.
 */
export function TaskAssignmentList({
  task,
  onStatusChange,
}: TaskAssignmentListProps) {
  const shown = visibleAssignments(task.assignments, task.recurrence)

  // Non-repeating: the store holds the full history, so every row is
  // rendered inline — open first, then terminal badges with Reopen for
  // managers. No separate history section.
  if (task.recurrence === null) {
    const all = sortAssignments(shown)
    return all.length > 0 ? (
      <ul className="divide-y rounded-md border">
        {all.map((assignment) => (
          <TaskAssignmentRow
            key={assignment.id}
            task={task}
            assignment={assignment}
            onStatusChange={onStatusChange}
          />
        ))}
      </ul>
    ) : null
  }

  // Repeating: open occurrences first, then the paginated history of
  // closed rows the history section owns.
  const openOccurrences = sortAssignments(
    shown.filter(isOpenAssignment)
  )
  const storeTerminal = task.assignments.filter((assignment) =>
    isTerminalStatus(assignment.status)
  )
  const openIds = openOccurrences.map((assignment) => assignment.id)
  // Sorted so sortAssignments re-orders can't retrigger the history
  // section's pagination reset.
  const historySignature = storeTerminal
    .map((assignment) => assignment.id)
    .sort()
    .join(",")

  return (
    <>
      {openOccurrences.length > 0 && (
        <ul className="divide-y rounded-md border">
          {openOccurrences.map((assignment) => (
            <TaskAssignmentRow
              key={assignment.id}
              task={task}
              assignment={assignment}
              onStatusChange={onStatusChange}
            />
          ))}
        </ul>
      )}
      <TaskDetailHistorySection
        task={task}
        storeTerminal={storeTerminal}
        openIds={openIds}
        historySignature={historySignature}
        onStatusChange={onStatusChange}
      />
    </>
  )
}
