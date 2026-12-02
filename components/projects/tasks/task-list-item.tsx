"use client"

import type { TaskWithAssignmentsDTO } from "@/actions/tasks/schemas"
import { ActionMenu } from "@/components/common/action-menu"
import { Money } from "@/components/common/money"
import { useHasPermission } from "@/components/common/permissions-provider"
import { Badge } from "@/components/ui/badge"
import { isOpenAssignment } from "@/lib/tasks/filter"
import {
  assigneeIdentities,
  visibleAssignments,
} from "@/lib/tasks/list"
import type { MenuAction } from "@/lib/types"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { cn } from "cn"
import {
  AlertTriangle,
  CalendarDays,
  CircleDot,
  MessageSquare,
  RefreshCw,
  Wallet,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import Link from "next/link"
import { createTaskArchiveAction } from "./task-archive-action"
import { TaskAssigneeStack } from "./task-assignee-stack"
import { taskPriorityColors } from "./task-priority-select"

interface TaskListItemProps {
  task: TaskWithAssignmentsDTO
  onDelete: (taskId: string) => Promise<void>
  onEdit: (task: TaskWithAssignmentsDTO) => void
  onUnarchive: (taskId: string) => void
  onComments: (task: TaskWithAssignmentsDTO) => void
  onArchiveRequest: (taskId: string) => void
  onArchiveDirect: (taskId: string) => void
}

/** One task row: a link body with the controls kept outside the anchor. */
export function TaskListItem({
  task,
  onDelete,
  onEdit,
  onUnarchive,
  onComments,
  onArchiveRequest,
  onArchiveDirect,
}: TaskListItemProps) {
  const t = useTranslations()
  const locale = useLocale()
  const { projectId, project, isOwner, isAdmin, members } =
    useProjectContextState()
  const canEditProject = useHasPermission("projects:edit")
  const canEdit = (isOwner || isAdmin) && canEditProject
  const canDeleteProject = useHasPermission("projects:delete")

  const openCount = task.assignments.filter(isOpenAssignment).length
  const statusParts = [
    ...(openCount > 0
      ? [t("projects.tasks.openCount", { count: openCount })]
      : []),
    ...(task.closedCount > 0
      ? [t("projects.tasks.closedCount", { count: task.closedCount })]
      : []),
  ]
  // The list once dropped the fallback when the assignee slot already said
  // "Unassigned" so an empty task never read "Unassigned · Unassigned".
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
    <div className="relative flex flex-col p-3">
        <Link
          href={`/app/proyectos/${projectId}/tasks/${task.id}`}
          className="flex w-full min-w-0 flex-col gap-1.5 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <span className="flex items-center gap-2 pr-10 md:pr-0">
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
            {!canEdit && (
              <span className="hidden md:inline">{priorityLabel}</span>
            )}
            <span className="hidden md:inline-flex">
              {assignees.length > 0 ? (
                <TaskAssigneeStack assignees={assignees} />
              ) : (
                <span>{t("common.unassigned")}</span>
              )}
            </span>
          </span>
          {/*
           * On a phone the last row holds the badges in the order
           * assignees → overdue → priority → recurrence.
           */}
          <span
            data-slot="task-badge-row"
            className="flex flex-wrap items-center gap-2 md:hidden"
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
        </Link>
        {/*
         * The controls sit outside the link: interactive controls cannot
         * nest inside an anchor, and the row actions must never open the task.
         */}
        <div className="absolute top-1.5 right-2 flex items-center gap-1 md:static">
          <ActionMenu
            entityName={task.name}
            onEdit={() => onEdit(task)}
            onDelete={() => onDelete(task.id)}
            canEdit={canEdit}
            canDelete={canDeleteProject}
            actions={[
              {
                key: "comments",
                label: t("common.comments"),
                icon: MessageSquare,
                onClick: () => onComments(task),
              },
              createTaskArchiveAction({
                labels: {
                  archive: t("projects.tasks.archiveTask"),
                  unarchive: t("projects.tasks.unarchiveTask"),
                },
                task,
                canArchive: canEdit,
                onArchiveRequest: () => onArchiveRequest(task.id),
                onArchiveDirect: () => onArchiveDirect(task.id),
                onUnarchive: () => onUnarchive(task.id),
              }),
            ].filter((action): action is MenuAction => action !== null)}
          />
      </div>
    </div>
  )
}
