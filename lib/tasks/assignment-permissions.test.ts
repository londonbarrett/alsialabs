import { describe, expect, it } from "vitest"

import type { TaskAssignmentDTO, TaskStatus } from "@/actions/tasks/schemas"
import {
  ALL_TASK_STATUSES,
  COLLABORATOR_TASK_STATUSES,
} from "@/actions/tasks/schemas"
import { getAllowedAssignmentStatuses } from "./assignment-permissions"

type AssignmentInput = Parameters<typeof getAllowedAssignmentStatuses>[0]

const input = (
  overrides: Partial<AssignmentInput> = {}
): AssignmentInput => ({
  isOwner: false,
  isAdmin: false,
  isCollaborator: false,
  currentUserId: "user-1",
  assignment: { userId: "user-1", status: "todo" },
  ...overrides,
})

const assignment = (
  userId: string,
  status: TaskStatus
): Pick<TaskAssignmentDTO, "userId" | "status"> => ({ userId, status })

describe("getAllowedAssignmentStatuses", () => {
  it("returns null for a terminal row, even for the owner", () => {
    expect(
      getAllowedAssignmentStatuses(
        input({
          isOwner: true,
          assignment: assignment("user-1", "done"),
        })
      )
    ).toBeNull()
  })

  it("returns all statuses for the owner on a non-terminal row", () => {
    expect(
      getAllowedAssignmentStatuses(
        input({ isOwner: true, assignment: assignment("user-2", "todo") })
      )
    ).toEqual(ALL_TASK_STATUSES)
  })

  it("returns all statuses for an admin on a non-terminal row", () => {
    expect(
      getAllowedAssignmentStatuses(
        input({ isAdmin: true, assignment: assignment("user-2", "blocked") })
      )
    ).toEqual(ALL_TASK_STATUSES)
  })

  it("returns collaborator statuses for a collaborator's own row", () => {
    expect(
      getAllowedAssignmentStatuses(
        input({
          isCollaborator: true,
          assignment: assignment("user-1", "in_progress"),
        })
      )
    ).toEqual(COLLABORATOR_TASK_STATUSES)
  })

  it("returns null for a collaborator on someone else's row", () => {
    expect(
      getAllowedAssignmentStatuses(
        input({
          isCollaborator: true,
          assignment: assignment("user-2", "todo"),
        })
      )
    ).toBeNull()
  })

  it("returns null for a viewer", () => {
    expect(getAllowedAssignmentStatuses(input())).toBeNull()
  })
})
