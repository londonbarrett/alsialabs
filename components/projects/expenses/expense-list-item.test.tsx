// @vitest-environment jsdom
import { ExpenseWithCategorySchema } from "@/actions/expenses/schemas"
import { ProjectInvoiceSchema } from "@/actions/invoices/schemas"
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import type { ExpenseRow } from "@/lib/types"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const ctx = vi.hoisted(() => ({
  edit: vi.fn(),
  remove: vi.fn(),
  unbind: vi.fn(),
}))

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))
vi.mock("@/components/common/money", () => ({
  Money: ({ value }: { value: string | number }) => (
    <span>{String(value)}</span>
  ),
}))
vi.mock("@/components/ui/badge", () => ({
  Badge: ({
    children,
    ...props
  }: {
    children: React.ReactNode
    [key: string]: unknown
  }) => <span {...props}>{children}</span>,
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
vi.mock("@/components/common/action-menu", () => ({
  ActionMenu: ({
    onEdit,
    onDelete,
    canEdit,
    actions,
  }: {
    onEdit?: () => void
    onDelete?: () => void
    canEdit?: boolean
    actions?: { key: string; onClick?: () => void }[]
  }) => (
    <div>
      {canEdit && onEdit && (
        <button onClick={onEdit}>edit-action</button>
      )}
      {onDelete && <button onClick={onDelete}>delete-action</button>}
      {actions?.map((action) => (
        <button key={action.key} onClick={action.onClick}>
          {action.key}
        </button>
      ))}
    </div>
  ),
}))

import { ExpenseListItem } from "./expense-list-item"

const actions = {
  onEditExpense: ctx.edit,
  onDeleteExpense: ctx.remove,
  onUnbindRequest: ctx.unbind,
}

function taskRow(): ExpenseRow {
  return {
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
      recurrence: "daily",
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
      closedCount: 3,
      totalCost: 10,
      overdue: false,
    }),
  }
}

function expenseRow(): ExpenseRow {
  return {
    key: "expense-1",
    type: "expense",
    date: "1 Nov 2026",
    sortDate: "2026-11-01",
    expense: ExpenseWithCategorySchema.parse({
      id: "expense-1",
      projectId: "project-1",
      categoryId: "category-1",
      description: "Office supplies",
      amount: "12.50",
      expenseDate: "2026-11-01",
      createdAt: new Date("2026-11-01T00:00:00Z"),
      updatedAt: new Date("2026-11-01T00:00:00Z"),
      categoryName: "Supplies",
      categorySlug: "supplies",
    }),
  }
}

function invoiceRow(): ExpenseRow {
  return {
    key: "invoice-1",
    type: "invoice",
    date: "1 Nov 2026",
    sortDate: "2026-11-01",
    invoice: ProjectInvoiceSchema.parse({
      id: "invoice-1",
      invoiceNumber: "INV-1",
      status: "paid",
      paidAmount: "20",
      issueDate: "2026-11-01",
    }),
  }
}

function renderItem(row: ExpenseRow, canEdit = true) {
  return render(
    <ExpenseListItem
      projectId="project-1"
      row={row}
      canEdit={canEdit}
      canDelete={canEdit}
      actions={actions}
    />
  )
}

describe("ExpenseListItem", () => {
  beforeEach(() => {
    ctx.edit.mockReset()
    ctx.remove.mockReset()
    ctx.unbind.mockReset()
  })

  it("links a task item to the spending panel", () => {
    renderItem(taskRow())

    const link = screen.getByRole("link", { name: /Detail task/ })
    expect(link.getAttribute("href")).toBe(
      "/app/proyectos/project-1/gastos/task-1"
    )
    expect(link.className).toContain("gap-2")
    expect(link.outerHTML).not.toContain("gap-1.5")
    const summary = link.querySelector(
      '[data-slot="expense-summary-row"]'
    )
    expect(summary?.textContent).toContain("projects.tasks.closedCount")
    expect(
      summary?.querySelector('[aria-label="common.cost"]')
    ).toBeTruthy()
    expect(
      summary?.querySelector('[aria-label="common.date"]')
    ).toBeTruthy()

    const badges = link.querySelector('[data-slot="expense-badge-row"]')
    expect(badges?.textContent).toContain("common.task")
    expect(screen.getByText("common.task").className).toContain("blue")
    expect(
      screen.getByLabelText("projects.tasks.recurring")
    ).toBeTruthy()

    const action = screen.getByLabelText("projects.tasks.assignments")
    expect(action.className).toContain("size-7")
    expect(
      action.querySelector("svg")?.getAttribute("class")
    ).toContain("size-4")
  })

  it("keeps expense edit and delete actions on the item", () => {
    renderItem(expenseRow())

    expect(screen.getByText("Supplies").className).toContain("teal")
    expect(
      document.querySelector('[data-slot="expense-badge-row"]')
        ?.textContent
    ).toContain("Supplies")
    fireEvent.click(screen.getByRole("button", { name: "edit-action" }))
    fireEvent.click(
      screen.getByRole("button", { name: "delete-action" })
    )

    expect(ctx.edit).toHaveBeenCalledOnce()
    expect(ctx.remove).toHaveBeenCalledOnce()
  })

  it("keeps the invoice unbind action on the item", () => {
    renderItem(invoiceRow())

    fireEvent.click(screen.getByRole("button", { name: "unbind" }))

    expect(ctx.unbind).toHaveBeenCalledOnce()
  })
})
