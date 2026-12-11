"use client"

import { ActionMenu } from "@/components/common/action-menu"
import { Money } from "@/components/common/money"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { ExpenseCardActions, ExpenseRow } from "@/lib/types"
import { cn } from "cn"
import {
  ListChecks,
  ListTodo,
  Receipt,
  RefreshCw,
  Unlink,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { type KeyboardEvent, useCallback } from "react"

type ExpensesTableProps = {
  projectId: string
  rows: ExpenseRow[]
  canEdit: boolean
  canDelete: boolean
  actions: ExpenseCardActions
}

export function ExpensesTable({
  projectId,
  rows,
  canEdit,
  canDelete,
  actions,
}: ExpensesTableProps) {
  const t = useTranslations()
  const router = useRouter()
  // The URL is the panel's only selection state; the route loads its first
  // page on the server and back/forward work like the task detail.
  const expenseHref = `/app/proyectos/${projectId}/gastos`
  const openPanel = useCallback(
    (taskId: string) => router.push(`${expenseHref}/${taskId}`),
    [router, expenseHref]
  )
  const handleRowKeyDown = useCallback(
    (
      event: KeyboardEvent<HTMLTableRowElement>,
      taskId: string | null
    ) => {
      if (!taskId || (event.key !== "Enter" && event.key !== " "))
        return
      event.preventDefault()
      openPanel(taskId)
    },
    [openPanel]
  )

  // The header shows Actions only for mutators.
  const showActions = canEdit || canDelete

  return (
    <div className="hidden overflow-auto rounded-md border md:block">
      {/* Fixed widths keep the index columns stable across rows. */}
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead
              scope="col"
              className={showActions ? "w-[40%]" : "w-[45%]"}
            >
              {t("common.description")}
            </TableHead>
            <TableHead
              scope="col"
              className={cn(
                "text-center",
                showActions ? "w-[11%]" : "w-[12%]"
              )}
            >
              {t("common.type")}
            </TableHead>
            <TableHead
              scope="col"
              className={cn(
                "text-center",
                showActions ? "w-[18%]" : "w-[20%]"
              )}
            >
              {t("common.amount")}
            </TableHead>
            <TableHead
              scope="col"
              className={cn(
                "text-center",
                showActions ? "w-[19%]" : "w-[23%]"
              )}
            >
              {t("common.date")}
            </TableHead>
            {showActions && (
              <TableHead scope="col" className="w-[12%] text-center">
                {t("common.actions")}
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            return (
              <TableRow
                key={row.key}
                data-sort-date={row.sortDate}
                tabIndex={row.type === "task" ? 0 : undefined}
                className={cn(
                  "[&>td]:py-3",
                  row.type === "task" && "cursor-pointer"
                )}
                onClick={
                  row.type === "task"
                    ? () => openPanel(row.task.id)
                    : undefined
                }
                onKeyDown={(event) =>
                  handleRowKeyDown(
                    event,
                    row.type === "task" ? row.task.id : null
                  )
                }
              >
                <TableCell className="font-medium">
                  {row.type === "task" ? (
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <ListTodo className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{row.task.name}</span>
                      {row.task.closedCount > 0 && (
                        <span className="text-xs text-muted-foreground">
                          {t("projects.tasks.closedCount", {
                            count: row.task.closedCount,
                          })}
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <Receipt className="h-4 w-4 shrink-0 text-muted-foreground" />
                      {row.type === "invoice"
                        ? row.invoice.invoiceNumber
                        : row.expense.description}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    {row.type === "task" ? (
                      <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                        {t("common.task")}
                      </Badge>
                    ) : row.type === "invoice" ? (
                      <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400">
                        {t("common.invoice")}
                      </Badge>
                    ) : row.expense.categorySlug ? (
                      <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-400">
                        {t.has(
                          `categoryNames.${row.expense.categorySlug}`
                        )
                          ? t(
                              `categoryNames.${row.expense.categorySlug}`
                            )
                          : row.expense.categoryName}
                      </Badge>
                    ) : (
                      "—"
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    {row.type === "task" ? (
                      <Money value={row.task.totalCost} />
                    ) : row.type === "invoice" ? (
                      <Money value={row.invoice.paidAmount} />
                    ) : (
                      <Money value={row.expense.amount} />
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex items-center justify-center gap-2">
                    <span>{row.date}</span>
                    {row.type === "task" && row.task.recurrence && (
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <Badge
                              variant="outline"
                              aria-label={t("projects.tasks.recurring")}
                              className="shrink-0"
                            >
                              <RefreshCw className="h-3 w-3" />
                            </Badge>
                          }
                        />
                        <TooltipContent>
                          {t("projects.tasks.recurring")}
                        </TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </TableCell>
                {showActions && (
                  <TableCell className="text-center">
                    {row.type === "task" ? (
                      <div className="flex justify-center">
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={t(
                                  "projects.tasks.assignments"
                                )}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openPanel(row.task.id)
                                }}
                              >
                                <ListChecks aria-hidden="true" />
                              </Button>
                            }
                          />
                          <TooltipContent>
                            {t("projects.tasks.assignments")}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    ) : (
                      <div className="flex justify-center">
                        {row.type === "invoice" ? (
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
                                onClick: () =>
                                  actions.onUnbindRequest(row.invoice),
                              },
                            ]}
                          />
                        ) : (
                          <ActionMenu
                            entityName={row.expense.description}
                            onEdit={
                              canEdit
                                ? () =>
                                    actions.onEditExpense(row.expense)
                                : undefined
                            }
                            onDelete={() =>
                              actions.onDeleteExpense(row.expense.id)
                            }
                            canEdit={canEdit}
                            canDelete={canDelete}
                          />
                        )}
                      </div>
                    )}
                  </TableCell>
                )}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}
