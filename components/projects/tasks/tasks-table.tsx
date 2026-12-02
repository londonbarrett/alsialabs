"use client"

import type {
  TaskPriorityDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { ActionMenu } from "@/components/common/action-menu"
import { Money } from "@/components/common/money"
import { useHasPermission } from "@/components/common/permissions-provider"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { MenuAction } from "@/lib/types"
import { isOpenAssignment } from "@/lib/tasks/filter"
import {
  assigneeIdentities,
  visibleAssignments,
} from "@/lib/tasks/list"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { AlertTriangle, MessageSquare, RefreshCw } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useRouter } from "next/navigation"
import { type MouseEvent, useCallback, useState } from "react"
import { TaskArchiveDialog } from "./task-archive-dialog"
import { createTaskArchiveAction } from "./task-archive-action"
import { TaskAssigneeStack } from "./task-assignee-stack"
import { TaskPrioritySelect } from "./task-priority-select"

interface TasksTableProps {
  tasks: TaskWithAssignmentsDTO[]
  onPriorityChange: (taskId: string, priority: TaskPriorityDTO) => void
  onDelete: (taskId: string) => Promise<void>
  onEdit: (task: TaskWithAssignmentsDTO) => void
  onArchive: (taskId: string, closeAs: "done" | "cancelled") => void
  onUnarchive: (taskId: string) => void
  onComments: (task: TaskWithAssignmentsDTO) => void
}

/**
 * The desktop tasks index: seven fixed columns, one row per task. The
 * task name links to the route-driven detail; assignment rows live only
 * in that panel, never inline here.
 */
export function TasksTable({
  tasks,
  onPriorityChange,
  onDelete,
  onEdit,
  onArchive,
  onUnarchive,
  onComments,
}: TasksTableProps) {
  const t = useTranslations()
  const locale = useLocale()
  const router = useRouter()
  const { projectId, project, isOwner, isAdmin, members } =
    useProjectContextState()
  const canEditProject = useHasPermission("projects:edit")
  const canEdit = (isOwner || isAdmin) && canEditProject
  const canDeleteProject = useHasPermission("projects:delete")
  const [archivingTaskId, setArchivingTaskId] = useState<string | null>(
    null
  )

  const handleArchive = useCallback(
    (taskId: string, closeAs: "done" | "cancelled") => {
      onArchive(taskId, closeAs)
      setArchivingTaskId(null)
    },
    [onArchive]
  )
  const handleDialogArchive = useCallback(
    (closeAs: "done" | "cancelled") => {
      if (archivingTaskId) handleArchive(archivingTaskId, closeAs)
    },
    [archivingTaskId, handleArchive]
  )
  const handleArchiveCancel = useCallback(
    () => setArchivingTaskId(null),
    []
  )

  // A row click navigates to the task route. Clicks on the row's own controls
  // (links, priority select, menu, tooltip badge) must keep their behavior.
  const handleRowClick = useCallback(
    (event: MouseEvent<HTMLTableRowElement>, taskId: string) => {
      if (
        (event.target as HTMLElement).closest(
          "a, button, select, input, [role='combobox'], [data-slot='tooltip-trigger'], [aria-label]"
        )
      )
        return
      router.push(`/app/proyectos/${projectId}/tasks/${taskId}`)
    },
    [projectId, router]
  )

  return (
    <div className="overflow-auto rounded-md border">
      {/* Fixed widths keep the index columns stable across rows. */}
      <Table className="min-w-275 table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-45">
              {t("projects.tasks.name")}
            </TableHead>
            <TableHead scope="col" className="w-27.5 text-center">
              {t("projects.tasks.assignees")}
            </TableHead>
            <TableHead scope="col" className="w-37.5 text-center">
              {t("common.status")}
            </TableHead>
            <TableHead scope="col" className="w-40 text-center">
              {t("common.dueDate")}
            </TableHead>
            <TableHead scope="col" className="w-27.5 text-center">
              {t("projects.tasks.totalCost")}
            </TableHead>
            <TableHead scope="col" className="w-35 text-center">
              {t("common.priority")}
            </TableHead>
            <TableHead scope="col" className="w-35 text-center">
              {t("common.actions")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => {
            const openCount = task.assignments.filter(isOpenAssignment)
              .length
            const shown = visibleAssignments(
              task.assignments,
              task.recurrence
            )
            const assignees = assigneeIdentities(
              task.assigneeIds,
              shown,
              task.assignments,
              members
            )
            // A simple summary: open assignments and closed assignments.
            const statusParts = [
              ...(openCount > 0
                ? [
                    t("projects.tasks.openCount", {
                      count: openCount,
                    }),
                  ]
                : []),
              ...(task.closedCount > 0
                ? [
                    t("projects.tasks.closedCount", {
                      count: task.closedCount,
                    }),
                  ]
                : []),
            ]
            const statusSummary =
              statusParts.length > 0
                ? statusParts.join(" · ")
                : t("common.unassigned")

            return (
              <TableRow
                key={task.id}
                data-task-id={task.id}
                className="group cursor-pointer"
                onClick={(event) => handleRowClick(event, task.id)}
              >
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 wrap-break-word whitespace-normal group-hover:underline">
                      {task.name}
                    </span>
                    {task.recurrence && (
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
                <TableCell className="text-center">
                  <div className="flex justify-center">
                    {assignees.length > 0 ? (
                      <TaskAssigneeStack assignees={assignees} />
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t("common.unassigned")}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-center group-hover:underline">
                  {statusSummary}
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex items-center justify-center gap-2">
                    {task.overdue && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive">
                        <AlertTriangle className="h-3 w-3" />
                        {t("common.overdue")}
                      </span>
                    )}
                    <span className="group-hover:underline">
                      {task.endDate
                        ? formatAssignmentDueDate(
                            task.endDate,
                            locale,
                            project.timeZone,
                            null
                          )
                        : "—"}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-center group-hover:underline">
                  <Money value={task.totalCost} />
                </TableCell>
                <TableCell
                  className="text-center"
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="flex justify-center">
                    {(isOwner || isAdmin) && canEdit ? (
                      <TaskPrioritySelect
                        priority={task.priority}
                        onPriorityChange={(p) =>
                          onPriorityChange(task.id, p)
                        }
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {task.priority
                          ? t(
                              `projects.tasks.priority.${task.priority}`
                            )
                          : t("projects.tasks.priority.none")}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex justify-center">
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
                            unarchive: t(
                              "projects.tasks.unarchiveTask"
                            ),
                          },
                          task,
                          canArchive: canEdit,
                          onArchiveRequest: () =>
                            setArchivingTaskId(task.id),
                          onArchiveDirect: () =>
                            handleArchive(task.id, "cancelled"),
                          onUnarchive: () => onUnarchive(task.id),
                        }),
                      ].filter(
                        (action): action is MenuAction =>
                          action !== null
                      )}
                    />
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <TaskArchiveDialog
        open={archivingTaskId !== null}
        onArchive={handleDialogArchive}
        onCancel={handleArchiveCancel}
      />
    </div>
  )
}