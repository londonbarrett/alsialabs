// @vitest-environment jsdom
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: { count?: number }) =>
    values?.count !== undefined ? `${key} ${values.count}` : key,
}))
vi.mock("@/stores/project-context/use-project-context-state", () => ({
  useProjectContextState: () => ({
    projectId: "project-1",
    project: { timeZone: "UTC" },
    isOwner: false,
    isAdmin: false,
    members: [],
  }),
}))
vi.mock("@/components/common/permissions-provider", () => ({
  useHasPermission: () => true,
}))
vi.mock("@/components/common/action-menu", () => ({
  ActionMenu: () => <div />,
}))
vi.mock("@/components/common/money", () => ({
  Money: ({ value }: { value: string | number }) => (
    <span>{String(value)}</span>
  ),
}))
vi.mock("./task-assignee-stack", () => ({
  TaskAssigneeStack: () => null,
}))
vi.mock("./task-priority-select", () => ({ taskPriorityColors: {} }))
vi.mock("./task-archive-action", () => ({
  createTaskArchiveAction: () => null,
}))

import { TaskListItem } from "./task-list-item"

const task = TaskWithAssignmentsSchema.parse({
  id: "task-1",
  projectId: "project-1",
  name: "Detail task",
  description: null,
  priority: null,
  cost: "",
  startDate: null,
  endDate: new Date("2026-11-01T12:00:00Z"),
  recurrence: null,
  interval: 1,
  daysOfWeek: null,
  startTime: null,
  endTime: null,
  archived: false,
  createdAt: new Date("2026-11-01T00:00:00Z"),
  updatedAt: new Date("2026-11-01T00:00:00Z"),
  assignments: [
    {
      id: "a1",
      taskId: "task-1",
      userId: "user-1",
      userName: "User One",
      userEmail: "user1@test.local",
      userImage: null,
      status: "todo",
      comment: null,
      cost: "0",
      startDate: new Date("2026-11-01T12:00:00Z"),
      endDate: new Date("2026-11-01T12:00:00Z"),
      timeZone: "UTC",
      startTime: null,
    },
  ],
  assigneeIds: [],
  commentCount: 0,
  closedCount: 2,
  totalCost: 10,
  overdue: false,
})

describe("TaskListItem", () => {
  it("uses the list-checks icon for the closed-assignment summary", () => {
    render(
      <TaskListItem
        task={task}
        onDelete={vi.fn()}
        onEdit={vi.fn()}
        onUnarchive={vi.fn()}
        onComments={vi.fn()}
        onArchiveRequest={vi.fn()}
        onArchiveDirect={vi.fn()}
      />
    )

    const link = screen.getByRole("link", { name: /Detail task/ })
    expect(link.className).toContain("gap-2")
    expect(link.outerHTML).not.toContain("gap-1.5")

    const summary = document.querySelector(
      '[data-slot="task-summary-row"]'
    )
    expect(
      summary?.querySelector("svg.lucide-list-checks")
    ).toBeTruthy()
    expect(summary?.querySelector("svg.lucide-circle-dot")).toBeNull()
  })
})
