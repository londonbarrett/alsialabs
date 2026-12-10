// @vitest-environment jsdom
import type {
  TaskAssignmentDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const ctx = vi.hoisted(() => ({
  isOwner: true,
  save: vi.fn(),
  cancel: vi.fn(),
}))

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))

vi.mock("@/stores/project-context/use-project-context-state", () => ({
  useProjectContextState: () => ({
    projectId: "project-1",
    project: { timeZone: "UTC" },
    currentUserId: "user-1",
    get isOwner() {
      return ctx.isOwner
    },
    isAdmin: false,
    isCollaborator: false,
  }),
}))

vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
  AvatarImage: () => null,
  AvatarFallback: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
}))

vi.mock("@/components/common/money", () => ({
  Money: ({ value }: { value: number | string }) => (
    <span>{value}</span>
  ),
}))
vi.mock("@/components/common/money-input", () => ({
  MoneyInput: ({ id }: { id?: string }) => <input id={id} />,
}))
vi.mock("@/components/ui/input", () => ({
  Input: ({ id }: { id?: string }) => <input id={id} />,
}))
vi.mock("./task-status-select", () => ({
  TaskStatusSelect: ({ id }: { id?: string }) => (
    <select id={id} data-slot="status-select" />
  ),
  taskStatusColors: {},
}))
vi.mock("./use-assignment-details-form", () => ({
  useAssignmentDetailsForm: () => ({
    values: { cost: "0", comment: "", status: "todo" },
    setField: vi.fn(),
    isDirty: true,
    isSubmitting: false,
    save: ctx.save,
    getDraft: () => ({ cost: "0", comment: "", status: "todo" }),
    cancel: ctx.cancel,
    beginSession: vi.fn(),
  }),
}))

import { TaskAssignmentRow } from "./task-assignment-row"

function makeAssignment(
  status: TaskAssignmentDTO["status"]
): TaskAssignmentDTO {
  return {
    id: "assignment-1",
    taskId: "task-1",
    userId: "user-1",
    userName: "Ada",
    userEmail: "ada@test.local",
    userImage: null,
    status,
    comment: null,
    cost: "0",
    startDate: new Date("2026-11-20T09:00:00Z"),
    endDate: new Date("2026-11-20T11:00:00Z"),
    timeZone: "UTC",
    startTime: null,
  }
}

function makeTask(
  recurrence: "daily" | null = null
): TaskWithAssignmentsDTO {
  return TaskWithAssignmentsSchema.parse({
    id: "task-1",
    projectId: "project-1",
    name: "Detail task",
    description: "",
    priority: null,
    cost: "",
    startDate: null,
    endDate: null,
    recurrence,
    interval: 1,
    daysOfWeek: null,
    startTime: null,
    endTime: null,
    archived: false,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    assignments: [],
    assigneeIds: [],
    commentCount: 0,
    closedCount: 0,
  })
}

function renderRow(
  status: TaskAssignmentDTO["status"],
  recurrence: "daily" | null = null
) {
  return render(
    <TaskAssignmentRow
      task={makeTask(recurrence)}
      assignment={makeAssignment(status)}
      onStatusChange={vi.fn()}
    />
  )
}

describe("TaskAssignmentRow", () => {
  beforeEach(() => {
    ctx.isOwner = true
    ctx.save.mockReset().mockResolvedValue(true)
    ctx.cancel.mockReset()
  })

  it("renders an open row as a labelled form with a due-date icon", () => {
    const { container } = renderRow("todo")

    expect(container.querySelector("form")).not.toBeNull()
    expect(screen.getByLabelText("common.status")).toBeTruthy()
    expect(screen.getByLabelText("common.cost")).toBeTruthy()
    expect(screen.getByLabelText("common.comments")).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "common.save" })
    ).toBeTruthy()
    expect(screen.getByLabelText("common.dueDate")).toBeTruthy()
    expect(
      screen.queryByRole("button", { name: "common.edit" })
    ).toBeNull()
  })

  it("puts the closed row's cost beside the due date and Reopen before Edit in the last row", () => {
    const { container } = renderRow("done")

    const due = screen.getByLabelText("common.dueDate")
    const cost = screen.getByLabelText("common.cost")
    expect(due.parentElement?.contains(cost)).toBe(true)
    expect(
      container.innerHTML.indexOf("projects.tasks.reopen")
    ).toBeLessThan(container.innerHTML.indexOf("common.edit"))
    const reopen = screen.getByRole("button", {
      name: "projects.tasks.reopen",
    })
    expect(reopen.parentElement?.className).toContain("justify-end")
  })

  it("opens a closed row's cost/note form with Cancel and Save", () => {
    const { container } = renderRow("done")

    expect(container.querySelector("form")).toBeNull()
    expect(screen.getByText("projects.tasks.status.done")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "common.edit" }))

    expect(container.querySelector("form")).not.toBeNull()
    expect(screen.queryByLabelText("common.status")).toBeNull()
    expect(
      screen.getByRole("button", { name: "common.cancel" })
    ).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "common.save" })
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole("button", { name: "common.cancel" })
    )
    expect(container.querySelector("form")).toBeNull()
    expect(ctx.cancel).toHaveBeenCalled()
  })

  it("closes the edit form before the save request settles", async () => {
    let resolveSave!: (value: unknown) => void
    ctx.save.mockReturnValue(
      new Promise((resolve) => {
        resolveSave = resolve
      })
    )
    const { container } = renderRow("done")
    fireEvent.click(screen.getByRole("button", { name: "common.edit" }))
    fireEvent.click(screen.getByRole("button", { name: "common.save" }))

    expect(container.querySelector("form")).toBeNull()
    await act(async () => {
      resolveSave({ cost: "0", comment: "", status: "todo" })
    })
  })

  it("never offers Reopen on a closed row of a repeating task", () => {
    renderRow("done", "daily")

    expect(
      screen.queryByRole("button", { name: "projects.tasks.reopen" })
    ).toBeNull()
    expect(
      screen.getByRole("button", { name: "common.edit" })
    ).toBeTruthy()
  })
})
