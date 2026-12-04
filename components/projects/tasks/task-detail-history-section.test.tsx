import type {
  TaskAssignmentDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import {
  DETAIL_PAGE_SIZE,
  TaskWithAssignmentsSchema,
} from "@/actions/tasks/schemas"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}))

vi.mock("@/stores/project-context/use-project-context-state", () => ({
  useProjectContextState: () => ({ projectId: "project-1" }),
}))

vi.mock("@/stores/project-tasks/use-project-tasks-actions", () => ({
  useProjectTasksActions: () => ({
    loadAssignmentHistory: () => Promise.resolve(null),
  }),
}))

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: {
    children: React.ReactNode
    [key: string]: unknown
  }) => <button {...props}>{children}</button>,
}))
vi.mock("@/components/ui/spinner", () => ({ Spinner: () => null }))
vi.mock("./task-assignment-row", () => ({
  TaskAssignmentRow: ({ assignment }: { assignment: TaskAssignmentDTO }) => (
    <li data-id={assignment.id} data-status={assignment.status}>
      {assignment.startDate?.toISOString()}
    </li>
  ),
}))

import { TaskDetailHistorySection } from "./task-detail-history-section"

function makeAssignment(
  id: string,
  status: TaskAssignmentDTO["status"],
  day: number
): TaskAssignmentDTO {
  return {
    id,
    taskId: "task-1",
    userId: "user-1",
    userName: null,
    userEmail: null,
    userImage: null,
    status,
    comment: null,
    cost: "0",
    startDate: new Date(Date.UTC(2026, 10, day)),
    endDate: null,
    timeZone: "UTC",
    startTime: null,
  }
}

function makeTask(assignments: TaskAssignmentDTO[]): TaskWithAssignmentsDTO {
  return TaskWithAssignmentsSchema.parse({
    id: "task-1",
    projectId: "project-1",
    name: "Detail task",
    description: "",
    priority: null,
    cost: "",
    startDate: null,
    endDate: null,
    recurrence: null,
    interval: 1,
    daysOfWeek: null,
    startTime: null,
    endTime: null,
    archived: false,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    assignments,
    assigneeIds: [],
    commentCount: 0,
    closedCount: assignments.filter((row) => row.status === "done").length,
  })
}

describe("TaskDetailHistorySection", () => {
  it("shows the newest 20 rows with open ones first, then closed by date", () => {
    const open = [
      makeAssignment("open-old", "todo", 2),
      makeAssignment("open-new", "in_progress", 9),
    ]
    const closed = Array.from({ length: 23 }, (_, i) =>
      makeAssignment(`closed-${i}`, "done", 1 + i)
    )
    const markup = renderToStaticMarkup(
      <TaskDetailHistorySection
        task={makeTask([...open, ...closed])}
        historySignature="membership"
        onStatusChange={vi.fn()}
      />
    )

    const ids = [...markup.matchAll(/data-id="([^"]+)"/g)].map((match) => match[1])
    expect(ids).toHaveLength(DETAIL_PAGE_SIZE)
    expect(ids.slice(0, 2)).toEqual(["open-new", "open-old"])
    expect(ids[2]).toBe("closed-22")
    expect(markup).toContain("common.loadMore")
  })
})
