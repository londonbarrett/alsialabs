"use client"

import type {
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Money } from "@/components/common/money"
import { Badge } from "@/components/ui/badge"
import { SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { isOpenAssignment } from "@/lib/tasks/filter"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { TaskAssignmentList } from "./task-assignment-list"

interface TaskDetailContentProps {
  task: TaskWithAssignmentsDTO
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * The body of the task detail, shared by every panel that shows it: the
 * task's summary on top, its occurrences below.
 */
export function TaskDetailContent({
  task,
  onStatusChange,
}: TaskDetailContentProps) {
  const t = useTranslations()
  const locale = useLocale()
  const { project } = useProjectContextState()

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

  return (
    <>
      <SheetHeader className="shrink-0 gap-2">
        <SheetTitle className="wrap-break-word">{task.name}</SheetTitle>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <span>{statusSummary}</span>
          <span className="inline-flex items-center gap-1.5">
            {task.overdue && (
              <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 font-medium text-destructive">
                <AlertTriangle className="h-3 w-3" />
                {t("common.overdue")}
              </span>
            )}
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
          <span>
            {t("common.priority")}:{" "}
            {task.priority
              ? t(`projects.tasks.priority.${task.priority}`)
              : t("projects.tasks.priority.none")}
          </span>
          <span className="inline-flex items-center gap-1">
            {t("projects.tasks.totalCost")}: <Money value={task.totalCost} />
          </span>
          {task.recurrence && (
            <Badge variant="outline" className="gap-1">
              <RefreshCw className="h-3 w-3" />
              {t("projects.tasks.recurring")}
            </Badge>
          )}
        </div>
      </SheetHeader>
      <div className="min-h-0 overflow-y-auto px-4 pb-4">
        <TaskAssignmentList task={task} onStatusChange={onStatusChange} />
      </div>
    </>
  )
}
