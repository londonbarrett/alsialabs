"use client"

import { ActionMenu } from "@/components/common/action-menu"
import { Money } from "@/components/common/money"
import { Badge } from "@/components/ui/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { ExpenseCardActions, ExpenseRow } from "@/lib/types"
import {
  CalendarDays,
  ListChecks,
  ListTodo,
  Receipt,
  RefreshCw,
  Unlink,
  Wallet,
} from "lucide-react"
import { useTranslations } from "next-intl"
import Link from "next/link"

type ExpenseListItemProps = {
  projectId: string
  row: ExpenseRow
  canEdit: boolean
  canDelete: boolean
  actions: ExpenseCardActions
}

/**
 * One item in the mobile expenses list: title, details, then badges. The
 * task body is a link to its spending panel; every control sits outside that
 * link so it never opens it.
 */
export function ExpenseListItem({
  projectId,
  row,
  canEdit,
  canDelete,
  actions,
}: ExpenseListItemProps) {
  const t = useTranslations()
  const expenseHref = `/app/proyectos/${projectId}/gastos`

  const body =
    row.type === "task" ? (
      <Link
        href={`${expenseHref}/${row.task.id}`}
        className="flex min-w-0 flex-col gap-2 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="flex items-center gap-2 pr-10 font-medium">
          <ListTodo className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 wrap-break-word">
            {row.task.name}
          </span>
        </span>
        <span
          data-slot="expense-summary-row"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
        >
          <span
            aria-label={t("common.date")}
            className="inline-flex items-center gap-2"
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            {row.date}
          </span>
          {row.task.closedCount > 0 && (
            <span className="inline-flex items-center gap-2">
              <ListChecks className="h-3.5 w-3.5 shrink-0" />
              {t("projects.tasks.closedCount", {
                count: row.task.closedCount,
              })}
            </span>
          )}
          <span
            aria-label={t("common.cost")}
            className="inline-flex items-center gap-2 tabular-nums"
          >
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <Money value={row.task.totalCost} />
          </span>
        </span>
        <span
          data-slot="expense-badge-row"
          className="flex flex-wrap items-center gap-2"
        >
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
            {t("common.task")}
          </Badge>
          {row.task.recurrence && (
            <Badge
              variant="outline"
              aria-label={t("projects.tasks.recurring")}
              className="gap-1"
            >
              <RefreshCw className="h-3 w-3" />
              {t("projects.tasks.recurring")}
            </Badge>
          )}
        </span>
      </Link>
    ) : (
      <div className="flex min-w-0 flex-col gap-2 pr-10">
        <span className="flex items-center gap-2 font-medium">
          <Receipt className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 wrap-break-word">
            {row.type === "invoice"
              ? row.invoice.invoiceNumber
              : row.expense.description}
          </span>
        </span>
        <span
          data-slot="expense-summary-row"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
        >
          <span
            aria-label={t("common.date")}
            className="inline-flex items-center gap-2"
          >
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            {row.date}
          </span>
          <span
            aria-label={t("common.amount")}
            className="inline-flex items-center gap-2 tabular-nums"
          >
            <Money
              value={
                row.type === "invoice"
                  ? row.invoice.paidAmount
                  : row.expense.amount
              }
            />
          </span>
        </span>
        <span
          data-slot="expense-badge-row"
          className="flex flex-wrap items-center gap-2"
        >
          {row.type === "invoice" ? (
            <Badge>{t("common.invoice")}</Badge>
          ) : row.expense.categoryName ? (
            <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400">
              {row.expense.categoryName}
            </Badge>
          ) : null}
        </span>
      </div>
    )

  return (
    <div className="relative flex flex-col p-3">
      {body}
      <div className="absolute top-1.5 right-2 flex items-center">
        {row.type === "task" ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  href={`${expenseHref}/${row.task.id}`}
                  aria-label={t("projects.tasks.assignments")}
                  className="inline-flex size-7 items-center justify-center rounded-md hover:bg-muted"
                >
                  <ListChecks className="size-4" aria-hidden="true" />
                </Link>
              }
            />
            <TooltipContent>
              {t("projects.tasks.assignments")}
            </TooltipContent>
          </Tooltip>
        ) : row.type === "invoice" ? (
          <ActionMenu
            entityName={row.invoice.invoiceNumber}
            canEdit={false}
            canDelete={false}
            actions={[
              {
                key: "unbind",
                label: t("myInvoices.unbindToProject"),
                icon: Unlink,
                destructive: true,
                onClick: () => actions.onUnbindRequest(row.invoice),
              },
            ]}
          />
        ) : (
          <ActionMenu
            entityName={row.expense.description}
            onEdit={
              canEdit
                ? () => actions.onEditExpense(row.expense)
                : undefined
            }
            onDelete={() => actions.onDeleteExpense(row.expense.id)}
            canEdit={canEdit}
            canDelete={canDelete}
          />
        )}
      </div>
    </div>
  )
}
