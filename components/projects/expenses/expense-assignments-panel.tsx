"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Money } from "@/components/common/money"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { useIsMobile } from "@/hooks/use-mobile"
import { ListChecks } from "lucide-react"
import { useTranslations } from "next-intl"
import { Suspense, useCallback } from "react"
import { ExpenseAssignmentPageLoader } from "./expense-assignment-page-loader"

type ExpenseAssignmentsPanelProps = {
  /** Controls the sheet so it plays its exit animation instead of unmounting. */
  open: boolean
  task: TaskWithAssignmentsDTO
  /** First closed-assignment page, still loading on the server. */
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
  onClose: () => void
}

/**
 * The spending view of a task: the same slide-over shell as the tasks tab,
 * with the same assignment item list — only its history query omits open
 * assignments. Its first page is loaded on the server through the route.
 */
export function ExpenseAssignmentsPanel({
  open,
  task,
  assignmentPagePromise,
  onClose,
}: ExpenseAssignmentsPanelProps) {
  const t = useTranslations()
  const isMobile = useIsMobile()

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) onClose()
    },
    [onClose]
  )

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={
          isMobile
            ? "max-h-[85vh] gap-2 overflow-y-auto rounded-t-xl"
            : "gap-2 overflow-y-auto data-[side=right]:sm:max-w-md data-[side=right]:lg:max-w-lg"
        }
      >
        <SheetHeader className="shrink-0 p-3">
          <SheetTitle className="sr-only">{task.name}</SheetTitle>
          <div className="flex w-full min-w-0 flex-col gap-2">
            <span
              data-slot="expense-panel-title"
              className="min-w-0 font-medium wrap-break-word"
            >
              {task.name}
            </span>
            <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
              <span>
                {t("projects.tasks.closedCount", {
                  count: task.closedCount,
                })}
              </span>
              <span data-slot="expense-panel-total">
                <Money value={task.totalCost} />
              </span>
            </span>
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <ListChecks className="size-4 shrink-0 text-muted-foreground" />
              {t("projects.tasks.assignments")}
            </h3>
          </div>
        </SheetHeader>
        <div className="min-h-0 overflow-y-auto px-2 pb-4">
          <Suspense
            fallback={
              <div className="flex min-h-24 items-center justify-center">
                <Spinner className="size-5" />
                <span className="sr-only">{t("common.loading")}</span>
              </div>
            }
          >
            <ExpenseAssignmentPageLoader
              task={task}
              assignmentPagePromise={assignmentPagePromise}
            />
          </Suspense>
        </div>
      </SheetContent>
    </Sheet>
  )
}
