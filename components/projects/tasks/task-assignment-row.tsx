"use client"

import type {
  TaskAssignmentDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Money } from "@/components/common/money"
import { MoneyInput } from "@/components/common/money-input"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { isTerminalStatus } from "@/lib/util/project-roles"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { Save } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useCallback } from "react"
import { getAllowedAssignmentStatuses } from "@/lib/tasks/assignment-permissions"
import {
  TaskStatusSelect,
  taskStatusColors,
} from "./task-status-select"
import { useAssignmentDetailsForm } from "./use-assignment-details-form"

interface TaskAssignmentRowProps {
  task: TaskWithAssignmentsDTO
  assignment: TaskAssignmentDTO
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * One occurrence of a task: who it belongs to, its status, when it is due
 * and what it cost. The cost and the performance note are editable for
 * owners and admins — the same fact the server gates them on — and read-only
 * for everyone else.
 *
 * A terminal row is history: it shows a badge instead of a select, and a
 * manager reopens it with the explicit button. The server only accepts a
 * reopen on a non-repeating task, so the button follows the same rule.
 */
export function TaskAssignmentRow({
  task,
  assignment,
  onStatusChange,
}: TaskAssignmentRowProps) {
  const t = useTranslations()
  const locale = useLocale()
  const {
    projectId,
    project,
    currentUserId,
    isOwner,
    isAdmin,
    isCollaborator,
  } = useProjectContextState()
  // Cost/comment editing is role-gated on the server (canManageWork), so the
  // inputs follow the same owner/admin fact — no separate permission code.
  const canEditCost = isOwner || isAdmin
  const terminal = isTerminalStatus(assignment.status)
  const allowedStatuses = getAllowedAssignmentStatuses({
    isOwner,
    isAdmin,
    isCollaborator,
    currentUserId,
    assignment,
  })
  const canReopen =
    terminal && (isOwner || isAdmin) && task.recurrence === null

  const { values, setField, isDirty, isSubmitting, save } =
    useAssignmentDetailsForm({
      projectId,
      taskId: task.id,
      assignmentId: assignment.id,
      cost: assignment.cost,
      comment: assignment.comment,
      terminal,
    })

  const handleStatusChange = useCallback(
    (status: TaskStatus) => {
      onStatusChange(task.id, assignment.id, status)
    },
    [onStatusChange, task.id, assignment.id]
  )

  const handleReopen = useCallback(() => {
    onStatusChange(task.id, assignment.id, "todo")
  }, [onStatusChange, task.id, assignment.id])

  // A row is one occurrence: show its due date, with time only for timed
  // work, never a start–end range or the task's all-day header date.
  const occurrence = assignment.endDate
    ? formatAssignmentDueDate(
        assignment.endDate,
        locale,
        project.timeZone,
        null
      )
    : "—"

  return (
    <li className="flex flex-col gap-3 p-3">
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <Avatar size="sm" className="border-2 border-background">
            <AvatarImage
              src={assignment.userImage ?? undefined}
              alt=""
            />
            <AvatarFallback>
              {(assignment.userName || assignment.userEmail || "")
                .slice(0, 2)
                .toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm">
              {assignment.userName || assignment.userEmail}
            </span>
            {assignment.userName && assignment.userEmail && (
              <span className="text-xs text-muted-foreground">
                {assignment.userEmail}
              </span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          {allowedStatuses ? (
            <TaskStatusSelect
              status={assignment.status}
              allowedStatuses={allowedStatuses}
              onStatusChange={handleStatusChange}
            />
          ) : (
            <>
              <Badge className={taskStatusColors[assignment.status]}>
                {t(`projects.tasks.status.${assignment.status}`)}
              </Badge>
              {canReopen && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReopen}
                >
                  {t("projects.tasks.reopen")}
                </Button>
              )}
            </>
          )}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">
        {occurrence}
      </span>
      {canEditCost ? (
        <div className="flex flex-col gap-2">
          <MoneyInput
            aria-label={t("common.cost")}
            className="h-8 w-29"
            value={values.cost}
            onChange={(value) => setField("cost", value)}
          />
          <div className="flex items-center gap-2">
            <Input
              maxLength={2000}
              placeholder={t("common.comments")}
              aria-label={t("common.comments")}
              className="h-8 min-w-0 flex-1"
              value={values.comment}
              onChange={(event) =>
                setField("comment", event.target.value)
              }
            />
            <Button
              type="button"
              size="sm"
              aria-label={t("common.save")}
              onClick={() => void save()}
              disabled={!isDirty || isSubmitting}
            >
              {isSubmitting ? <Spinner /> : <Save aria-hidden="true" />}
              {t("common.save")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <span className="text-sm tabular-nums">
            <Money value={assignment.cost} />
          </span>
          {assignment.comment && (
            <span className="text-sm text-muted-foreground">
              {assignment.comment}
            </span>
          )}
        </div>
      )}
    </li>
  )
}
