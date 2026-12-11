"use client"

import { DestructiveDialog } from "@/components/common/destructive-dialog"
import { Money } from "@/components/common/money"
import { useHasPermission } from "@/components/common/permissions-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import type { Expense } from "@/lib/drizzle/schema"
import type { ExpenseWithCategoryDTO } from "@/actions/expenses/schemas"
import type { ProjectInvoiceDTO } from "@/actions/invoices/schemas"
import { sumMoney } from "@/lib/costs/delta"
import type { ExpenseCardActions } from "@/lib/types"
import { formatDueDate } from "@/lib/util/tasks"
import { useExpensesActions } from "@/stores/expenses/use-expenses-actions"
import { useExpensesState } from "@/stores/expenses/use-expenses-state"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { useProjectTasksState } from "@/stores/project-tasks/use-project-tasks-state"
import { cn } from "cn"
import { Plus, Receipt, Wallet } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useCallback, useState } from "react"
import { ExpenseDialog } from "./expense-dialog"
import { ExpensesCardMobile } from "./expenses-card-mobile"
import { ExpensesTable } from "./expenses-table"

type ProjectExpensesProps = {
  categories: { id: string; slug: string; name: string }[]
}

function formatRowDate(
  value: Date | string,
  locale: string,
  timeZone: string
): string {
  // DB date columns are calendar days, not instants; midday keeps the same
  // day after conversion into the project's zone.
  const date =
    value instanceof Date ? value : new Date(`${value}T12:00:00`)
  return formatDueDate(date, locale, timeZone, null)
}

export function ProjectExpenses({ categories }: ProjectExpensesProps) {
  const t = useTranslations()
  const locale = useLocale()
  const { project, projectId, isOwner, isAdmin } =
    useProjectContextState()
  const budget = project.budget ?? null
  const canEditProject = useHasPermission("projects:edit")
  const canEdit =
    useHasPermission("expenses:create") ||
    ((isOwner || isAdmin) && canEditProject)
  const canDeleteExpense = useHasPermission("expenses:delete")
  const canDelete = canDeleteExpense || isOwner || isAdmin

  const { expenses, invoices } = useExpensesState()
  const { tasks } = useProjectTasksState()
  const { saveExpense, deleteExpense, unbindInvoice } =
    useExpensesActions()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<
    ExpenseWithCategoryDTO | undefined
  >()
  // One confirmation for both presentations, so the dialog text is never in
  // the DOM twice (the hidden presentation is still mounted).
  const [unbindTarget, setUnbindTarget] =
    useState<ProjectInvoiceDTO | null>(null)

  function openNew() {
    setEditingExpense(undefined)
    setDialogOpen(true)
  }

  function openEdit(expense: ExpenseWithCategoryDTO) {
    setEditingExpense(expense)
    setDialogOpen(true)
  }

  function handleOpenChange(open: boolean) {
    setDialogOpen(open)
    if (!open) setEditingExpense(undefined)
  }

  function handleDeleteExpense(expenseId: string) {
    deleteExpense({ projectId, expenseId })
  }

  const requestUnbind = useCallback(
    (invoice: ProjectInvoiceDTO) => setUnbindTarget(invoice),
    []
  )
  const confirmUnbind = useCallback(() => {
    if (unbindTarget) unbindInvoice(unbindTarget.id)
    setUnbindTarget(null)
  }, [unbindTarget, unbindInvoice])
  const cancelUnbind = useCallback(() => setUnbindTarget(null), [])

  const actions: ExpenseCardActions = {
    onEditExpense: openEdit,
    onDeleteExpense: handleDeleteExpense,
    onUnbindRequest: requestUnbind,
  }

  function handleExpenseSubmit(data: Expense) {
    saveExpense({ data, categories, editingExpense })
  }

  // Only tasks with closed assignments have anything to show or count.
  const taskRows = tasks.filter((task) => task.closedCount > 0)
  const total = sumMoney([
    ...expenses.map((e) => e.amount),
    ...invoices.map((i) => i.paidAmount),
    ...taskRows.map((task) => task.totalCost),
  ])
  const hasItems =
    expenses.length > 0 || invoices.length > 0 || taskRows.length > 0
  const budgetNum = budget ? Number(budget) : 0
  const spendPct =
    budgetNum > 0
      ? Math.min(100, Math.round((total / budgetNum) * 100))
      : 0
  const overBudget = budgetNum > 0 && total > budgetNum

  const rows = [
    ...taskRows.map((task) => ({
      key: `task-${task.id}`,
      type: "task" as const,
      task,
      date: task.createdAt
        ? formatRowDate(
            new Date(task.createdAt),
            locale,
            project.timeZone
          )
        : "—",
      sortDate: task.createdAt
        ? new Date(task.createdAt).toISOString()
        : "",
    })),
    ...expenses.map((expense) => ({
      key: expense.id,
      type: "expense" as const,
      expense,
      date: formatRowDate(
        expense.expenseDate,
        locale,
        project.timeZone
      ),
      sortDate: expense.expenseDate,
    })),
    ...invoices.map((invoice) => ({
      key: invoice.id,
      type: "invoice" as const,
      invoice,
      date: formatRowDate(invoice.issueDate, locale, project.timeZone),
      sortDate: invoice.issueDate,
    })),
  ].sort((a, b) => b.sortDate.localeCompare(a.sortDate))

  return (
    <Card className="flex-1 rounded-none bg-transparent py-0 shadow-none ring-0 md:rounded-xl md:bg-card md:py-(--card-spacing) md:shadow-xs md:ring-1 md:ring-foreground/10">
      <CardHeader className="px-0 md:px-(--card-spacing)">
        <CardTitle className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <span className="col-start-1 hidden items-center gap-2 md:flex">
            <Receipt className="h-4 w-4" />
            {t("common.expenses")}
          </span>
          <div className="col-start-3 flex items-center justify-end gap-3">
            <span
              data-slot="expense-header-total"
              className="inline-flex items-center gap-1.5 text-sm font-medium tabular-nums"
            >
              <Wallet
                className="h-4 w-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="text-muted-foreground">
                {t("common.total")}
              </span>
              <Money value={total} />
            </span>
            {canEdit && (
              <Button
                onClick={openNew}
                size="sm"
                className="hidden md:inline-flex"
              >
                <Plus data-icon="inline-start" />
                {t("projects.expenses.addExpense")}
              </Button>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-0 md:px-(--card-spacing)">
        {budgetNum > 0 && (
          <>
            <div className="mb-6 flex flex-col gap-2">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium">
                  <Wallet className="size-4 text-muted-foreground" />
                  {t("common.budget")}
                </span>
                <span
                  className={cn(
                    "tabular-nums",
                    overBudget && "text-red-600 dark:text-red-400"
                  )}
                >
                  <Money value={total} />{" "}
                  <span className="text-muted-foreground">
                    / <Money value={budgetNum} />
                  </span>
                </span>
              </div>
              <Progress
                value={spendPct}
                className={cn(
                  overBudget &&
                    "**:data-[slot=progress-indicator]:bg-red-500"
                )}
              />
              <p className="text-xs text-muted-foreground">
                {t("projects.card.ofBudgetUsed", { pct: spendPct })}
                {overBudget && (
                  <span className="text-red-600 dark:text-red-400">
                    {" "}
                    · {t("projects.card.overBudget")}
                  </span>
                )}
              </p>
            </div>
          </>
        )}
        {hasItems ? (
          <>
            <ExpensesTable
              projectId={projectId}
              rows={rows}
              canEdit={canEdit}
              canDelete={canDelete}
              actions={actions}
            />
            <ExpensesCardMobile
              projectId={projectId}
              rows={rows}
              canEdit={canEdit}
              canDelete={canDelete}
              canAdd={canEdit}
              onAdd={openNew}
              actions={actions}
            />
          </>
        ) : (
          <div
            data-slot="expenses-empty"
            className="flex flex-1 flex-col items-center gap-3 pt-8 text-center"
          >
            <p className="text-sm text-muted-foreground">
              {t("projects.expenses.noExpenses")}
            </p>
            {canEdit && (
              <Button onClick={openNew} size="sm">
                <Plus data-icon="inline-start" />
                {t("projects.expenses.addExpense")}
              </Button>
            )}
          </div>
        )}
      </CardContent>

      <DestructiveDialog
        open={unbindTarget !== null}
        title={t("myInvoices.unbindToProject")}
        message={t("myInvoices.confirmUnbind")}
        confirmLabel={t("myInvoices.unbind")}
        onConfirm={confirmUnbind}
        onCancel={cancelUnbind}
      />
      <ExpenseDialog
        projectId={projectId}
        expense={editingExpense}
        categories={categories}
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        onSubmit={(data) => {
          setDialogOpen(false)
          setEditingExpense(undefined)
          handleExpenseSubmit(data)
        }}
      />
    </Card>
  )
}
