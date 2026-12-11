// @vitest-environment jsdom
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import type { ExpenseRow } from "@/lib/types"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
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
vi.mock("./expense-list", () => ({
  ExpenseList: () => <div data-slot="expense-list" />,
}))

import { ExpensesCardMobile } from "./expenses-card-mobile"

const rows: ExpenseRow[] = [
  {
    key: "task-1",
    type: "task",
    date: "1 Nov 2026",
    sortDate: "2026-11-01",
    task: TaskWithAssignmentsSchema.parse({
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
      assignments: [],
      assigneeIds: [],
      commentCount: 0,
      closedCount: 1,
      totalCost: 10,
      overdue: false,
    }),
  },
]

const actions = {
  onEditExpense: vi.fn(),
  onDeleteExpense: vi.fn(),
  onUnbindRequest: vi.fn(),
}

function renderMobile(canAdd: boolean, onAdd = vi.fn()) {
  return render(
    <ExpensesCardMobile
      projectId="project-1"
      rows={rows}
      canEdit={canAdd}
      canDelete={canAdd}
      canAdd={canAdd}
      onAdd={onAdd}
      actions={actions}
    />
  )
}

describe("ExpensesCardMobile", () => {
  it("offers the add-expense label and FAB like the task card", () => {
    const onAdd = vi.fn()
    renderMobile(true, onAdd)

    expect(
      document.querySelector('[data-slot="add-expense-label"]')
    ).toBeTruthy()
    expect(
      screen.getByLabelText("projects.expenses.addExpense")
    ).toBeTruthy()

    fireEvent.click(
      document.querySelector(
        '[data-slot="add-expense-label"]'
      ) as Element
    )
    expect(onAdd).toHaveBeenCalledOnce()
  })

  it("hides the add controls for a viewer who cannot add", () => {
    renderMobile(false)

    expect(
      document.querySelector('[data-slot="add-expense-label"]')
    ).toBeNull()
    expect(
      screen.queryByLabelText("projects.expenses.addExpense")
    ).toBeNull()
  })
})
