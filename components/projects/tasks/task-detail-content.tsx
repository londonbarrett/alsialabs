"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Money } from "@/components/common/money"
import { Badge } from "@/components/ui/badge"
import { SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { isOpenAssignment } from "@/lib/tasks/filter"
import {
  assigneeIdentities,
  visibleAssignments,
} from "@/lib/tasks/list"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { cn } from "cn"
import {
  AlertTriangle,
  CalendarDays,
  CircleDot,
  ListChecks,
  RefreshCw,
  Wallet,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { Suspense } from "react"
import { AssignmentPageLoader } from "./assignment-page-loader"
import { TaskAssigneeStack } from "./task-assignee-stack"
import { taskPriorityColors } from "./task-priority-select"

interface TaskDetailContentProps {
  task: TaskWithAssignmentsDTO
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * The body of the task detail, shared by every panel that shows it: a
 * header using the mobile list row's presentation at every width, then the
 * task's assignments. The row's action menu is deliberately not copied —
 * the detail already has its own close control and no row actions belong
 * in a header.
 */
export function TaskDetailContent({
  task,
  assignmentPagePromise,
  onStatusChange,
}: TaskDetailContentProps) {
  const t = useTranslations()
  const locale = useLocale()
  const { project, members } = useProjectContextState()

  // The same summary the list shows: how much work is open, how much is
  // closed, and — when the task has neither — that nobody is on it.
  const openCount = task.assignments.filter(isOpenAssignment).length
  const statusParts = [
    ...(openCount > 0
      ? [t("projects.tasks.openCount", { count: openCount })]
      : []),
    ...(task.closedCount > 0
      ? [t("projects.tasks.closedCount", { count: task.closedCount })]
      : []),
  ]
  const statusSummary =
    statusParts.length > 0
      ? statusParts.join(" · ")
      : t("common.unassigned")
  const priorityLabel = task.priority
    ? t(`projects.tasks.priority.${task.priority}`)
    : t("projects.tasks.priority.none")
  const assignees = assigneeIdentities(
    task.assigneeIds,
    visibleAssignments(task.assignments, task.recurrence),
    task.assignments,
    members
  )

  return (
    <>
      <SheetHeader className="shrink-0 p-3">
        {/* The visible name carries the list row's styling; the sheet's
            accessibility title stays in the tree but out of sight. */}
        <SheetTitle className="sr-only">{task.name}</SheetTitle>
        <div className="flex w-full min-w-0 flex-col gap-3">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 wrap-break-word font-medium">
              {task.name}
            </span>
          </span>
          <span
            data-slot="task-summary-row"
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground"
          >
            <span
              aria-label={t("common.dueDate")}
              className="inline-flex items-center gap-1.5"
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              <span>
                {task.endDate
                  ? formatAssignmentDueDate(
                      task.endDate,
                      locale,
                      project.timeZone,
                      null
                    )
                  : "—"}
              </span>
            </span>
            {statusSummary && (
              <span
                aria-label={t("common.status")}
                className="inline-flex items-center gap-1.5"
              >
                <CircleDot className="h-3.5 w-3.5 shrink-0" />
                {statusSummary}
              </span>
            )}
            <span
              aria-label={t("projects.tasks.totalCost")}
              className="inline-flex items-center gap-1.5"
            >
              <Wallet className="h-3.5 w-3.5 shrink-0" />
              <Money value={task.totalCost} />
            </span>
          </span>
          {/*
           * The last row holds the badges in the order
           * assignees → overdue → priority → recurrence, at every width
           * so the detail header reads the same on phone and desktop.
           */}
          <span
            data-slot="task-badge-row"
            className="flex flex-wrap items-center gap-2"
          >
            {assignees.length > 0 ? (
              <span
                aria-label={t("projects.tasks.assignees")}
                className="inline-flex items-center"
              >
                <TaskAssigneeStack assignees={assignees} />
              </span>
            ) : (
              <Badge
                variant="outline"
                aria-label={t("projects.tasks.assignees")}
              >
                {t("common.unassigned")}
              </Badge>
            )}
            {task.overdue && (
              <Badge
                aria-label={t("common.overdue")}
                className="gap-1 bg-destructive/10 text-destructive"
              >
                <AlertTriangle className="h-3 w-3" />
                {t("common.overdue")}
              </Badge>
            )}
            <Badge
              aria-label={t("common.priority")}
              className={cn(task.priority && taskPriorityColors[task.priority])}
            >
              {priorityLabel}
            </Badge>
            {task.recurrence && (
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
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <ListChecks className="h-4 w-4 shrink-0 text-muted-foreground" />
            {t("projects.tasks.assignments")}
          </h3>
        </div>
      </SheetHeader>
      <div className="min-h-0 overflow-y-auto px-4 pt-1 pb-4">
        <Suspense
          fallback={
            <div className="flex min-h-24 items-center justify-center">
              <Spinner className="size-5" />
              <span className="sr-only">{t("common.loading")}</span>
            </div>
          }
        >
          <AssignmentPageLoader
            task={task}
            assignmentPagePromise={assignmentPagePromise}
            onStatusChange={onStatusChange}
          />
        </Suspense>
      </div>
    </>
  )
}
