import type { TaskAssignmentDTO, TaskStatus } from "@/actions/tasks/schemas"
import {
  ALL_TASK_STATUSES,
  COLLABORATOR_TASK_STATUSES,
} from "@/actions/tasks/schemas"
import { isTerminalStatus } from "@/lib/util/project-roles"

interface AllowedAssignmentStatusesInput {
  isOwner: boolean
  isAdmin: boolean
  isCollaborator: boolean
  currentUserId: string
  assignment: Pick<TaskAssignmentDTO, "userId" | "status">
}

/**
 * Statuses a viewer may pick for one assignment row, or `null` when the row
 * stays read-only: terminal rows are history even for the owner/admin, and a
 * collaborator only ever edits their own row.
 */
export function getAllowedAssignmentStatuses({
  isOwner,
  isAdmin,
  isCollaborator,
  currentUserId,
  assignment,
}: AllowedAssignmentStatusesInput): readonly TaskStatus[] | null {
  if (isTerminalStatus(assignment.status)) return null
  if (isOwner || isAdmin) return ALL_TASK_STATUSES
  if (isCollaborator && assignment.userId === currentUserId) {
    return COLLABORATOR_TASK_STATUSES
  }
  return null
}
