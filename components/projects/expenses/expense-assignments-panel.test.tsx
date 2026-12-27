// @vitest-environment jsdom
import type {
  TaskAssignmentDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import { act, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const ctx = vi.hoisted(() => ({
  side: "" as string,
  onOpenChange: null as ((open: boolean) => void) | null,
}))

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string, values?: { count?: number }) =>
    values?.count !== undefined ? `${key} ${values.count}` : key,
}))

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({
    children,
    onOpenChange,
  }: {
    children: React.ReactNode
    onOpenChange?: (open: boolean) => void
  }) => {
    ctx.onOpenChange = onOpenChange ?? null
    return <div data-slot="sheet">{children}</div>
  },
  SheetContent: ({
    children,
    side,
  }: {
    children: React.ReactNode
    side?: string
  }) => {
    ctx.side = side ?? ""
    return <div data-slot="sheet-content">{children}</div>
  },
  SheetHeader: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  SheetTitle: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
}))

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }))
vi.mock("@/components/common/money", () => ({
  Money: ({ value }: { value: number | string }) => (
    <span>{String(value)}</span>
  ),
}))
vi.mock("./expense-assignment-page-loader", () => ({
  ExpenseAssignmentPageLoader: ({
    task,
  }: {
    task: TaskWithAssignmentsDTO
  }) => <div data-slot="assignment-list">{task.name}</div>,
}))

import { ExpenseAssignmentsPanel } from "./expense-assignments-panel"

function makeAssignment(
  overrides: Partial<TaskAssignmentDTO> = {}
): TaskAssignmentDTO {
  return {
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
    ...overrides,
  }
}

function makeTask(): TaskWithAssignmentsDTO {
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
    assignments: [makeAssignment()],
    assigneeIds: [],
    commentCount: 0,
    closedCount: 1,
    totalCost: 10,
    overdue: false,
  })
}

const pagePromise = Promise.resolve({ assignments: [], hasMore: false })

describe("ExpenseAssignmentsPanel", () => {
  it("renders the task's spending detail in a desktop sheet", () => {
    render(
      <ExpenseAssignmentsPanel
        open
        task={makeTask()}
        assignmentPagePromise={pagePromise}
        onClose={vi.fn()}
      />
    )

    expect(
      document.querySelector('[data-slot="expense-panel-title"]')
        ?.textContent
    ).toBe("Detail task")
    expect(
      screen.getByText("projects.tasks.closedCount 1")
    ).toBeTruthy()
    expect(
      screen.getByText("Detail task", {
        selector: '[data-slot="assignment-list"]',
      })
    ).toBeTruthy()
    expect(ctx.side).toBe("right")
  })

  it("calls onClose when the sheet is dismissed", () => {
    const onClose = vi.fn()
    render(
      <ExpenseAssignmentsPanel
        open
        task={makeTask()}
        assignmentPagePromise={pagePromise}
        onClose={onClose}
      />
    )

    act(() => ctx.onOpenChange?.(false))

    expect(onClose).toHaveBeenCalledOnce()
  })
})
