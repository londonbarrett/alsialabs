// @vitest-environment jsdom
import type {
  TaskAssignmentDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const ctx = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: ctx.push }),
}))
vi.mock("@/components/common/action-menu", () => ({
  ActionMenu: () => <button>menu</button>,
}))
vi.mock("@/components/common/destructive-dialog", () => ({
  DestructiveDialog: () => null,
}))
vi.mock("@/components/common/money", () => ({
  Money: ({ value }: { value: number | string }) => (
    <span>{String(value)}</span>
  ),
}))
vi.mock("@/components/ui/badge", () => ({
  Badge: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
}))
vi.mock("@/components/ui/tooltip", () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  TooltipTrigger: ({
    render,
    children,
  }: {
    render?: React.ReactElement
    children?: React.ReactNode
  }) => <>{render ?? children ?? null}</>,
  TooltipContent: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
}))

import { ExpensesTable } from "./expenses-table"

const TASK_URL = "/app/proyectos/project-1/gastos/task-1"

function makeTask(): TaskWithAssignmentsDTO {
  const assignment: TaskAssignmentDTO = {
    id: "assignment-1",
    taskId: "task-1",
    userId: "user-1",
    userName: "Done Person",
    userEmail: "done@example.com",
    userImage: null,
    status: "done",
    comment: null,
    cost: "10.00",
    startDate: new Date("2026-11-01T12:00:00Z"),
    endDate: new Date("2026-11-01T12:00:00Z"),
    timeZone: "UTC",
    startTime: null,
  }

  return TaskWithAssignmentsSchema.parse({
    id: "task-1",
    projectId: "project-1",
    name: "Detail task",
    description: null,
    priority: "high",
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
    assignments: [assignment],
    assigneeIds: [],
    commentCount: 0,
    closedCount: 1,
    totalCost: 10,
    overdue: false,
  })
}

function rows(): Parameters<typeof ExpensesTable>[0]["rows"] {
  return [
    {
      key: "task-1",
      type: "task",
      task: makeTask(),
      date: "1 Nov 2026",
      sortDate: "2026-11-01",
    },
  ]
}

function renderTable(canEdit: boolean) {
  return render(
    <ExpensesTable
      projectId="project-1"
      rows={rows()}
      canEdit={canEdit}
      canDelete={canEdit}
      actions={{
        onEditExpense: vi.fn(),
        onDeleteExpense: vi.fn(),
        onUnbindRequest: vi.fn(),
      }}
    />
  )
}

describe("ExpensesTable task rows", () => {
  beforeEach(() => ctx.push.mockReset())

  it("navigates to the spending route when a task row is clicked", () => {
    renderTable(false)

    fireEvent.click(screen.getByText("Detail task"))

    expect(ctx.push).toHaveBeenCalledWith(TASK_URL)
  })

  it("replaces the inline assignments toggle with an open-panel button", () => {
    renderTable(true)

    expect(
      screen.queryByLabelText("projects.tasks.assignmentsToggle")
    ).toBeNull()
    expect(
      screen.getByLabelText("projects.tasks.assignments")
    ).toBeTruthy()
  })

  it("navigates from the actions button", () => {
    renderTable(true)

    fireEvent.click(screen.getByLabelText("projects.tasks.assignments"))

    expect(ctx.push).toHaveBeenCalledWith(TASK_URL)
  })

  it("opens the route from the keyboard on a task row", () => {
    renderTable(false)

    const taskRow = screen.getByRole("row", { name: /Detail task/ })
    expect(taskRow.getAttribute("tabindex")).toBe("0")
    fireEvent.keyDown(taskRow, { key: "Enter" })

    expect(ctx.push).toHaveBeenCalledWith(TASK_URL)
  })
})
