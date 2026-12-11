"use client"

import type {
  TaskAssignmentDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { ActionMenu } from "@/components/common/action-menu"
import { Money } from "@/components/common/money"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import type { MenuAction } from "@/lib/types"
import { isTerminalStatus } from "@/lib/util/project-roles"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { CalendarDays, RotateCcw, Wallet } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useCallback, useRef, useState } from "react"
import { getAllowedAssignmentStatuses } from "@/lib/tasks/assignment-permissions"
import { AssignmentDetailsForm } from "./assignment-details-form"
import { taskStatusColors } from "./task-status-select"

type TaskAssignmentRowProps = {
  task: TaskWithAssignmentsDTO
  assignment: TaskAssignmentDTO
  /** Lets the list apply saved fields to rows the store does not hold. */
  onSaved?: (
    saved: Pick<TaskAssignmentDTO, "id" | "cost" | "comment">
  ) => void
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * One occurrence of a task: who it belongs to, when it is due and what it
 * cost. The row only decides which presentation to show — an open form, an
 * editable terminal row, or read-only details. The fields, handlers and
 * mutations live in `AssignmentDetailsForm` and its colocated hook.
 */
export function TaskAssignmentRow({
  task,
  assignment,
  onSaved,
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
  const [editing, setEditing] = useState(false)
  // The row owns the edit lifecycle; the form gets a session id so a save
  // resolving after a newer Edit click cannot reset that newer form.
  const [editSession, setEditSession] = useState(0)
  const editSessionRef = useRef(0)
  const isCurrentSession = useCallback(
    (session: number) => editSessionRef.current === session,
    []
  )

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

  const openEditor = useCallback(() => {
    editSessionRef.current += 1
    setEditSession(editSessionRef.current)
    setEditing(true)
  }, [])

  const closeEditor = useCallback(() => setEditing(false), [])

  const handleReopen = useCallback(() => {
    onStatusChange(task.id, assignment.id, "todo")
  }, [onStatusChange, task.id, assignment.id])

  const occurrence = assignment.endDate
    ? formatAssignmentDueDate(
        assignment.endDate,
        locale,
        project.timeZone,
        null
      )
    : "—"

  const readOnlyDetails = (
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
  )

  const closedDetails = assignment.comment ? (
    <span className="text-sm text-muted-foreground">
      {assignment.comment}
    </span>
  ) : null

  // Reopen belongs with the row's other actions, not in its detail rows.
  const rowActions: MenuAction[] = canReopen
    ? [
        {
          key: "reopen",
          label: t("projects.tasks.reopen"),
          icon: RotateCcw,
          onClick: handleReopen,
        },
      ]
    : []

  const openForm = (
    <AssignmentDetailsForm
      mode="open"
      projectId={projectId}
      taskId={task.id}
      assignment={assignment}
      statusOptions={allowedStatuses ?? []}
      canEditCost={canEditCost}
      session={editSession}
      isCurrentSession={isCurrentSession}
      onSaved={onSaved}
      onDone={closeEditor}
    />
  )

  const closedForm = (
    <AssignmentDetailsForm
      mode="closed"
      projectId={projectId}
      taskId={task.id}
      assignment={assignment}
      session={editSession}
      isCurrentSession={isCurrentSession}
      onSaved={onSaved}
      onDone={closeEditor}
    />
  )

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
        {terminal && !editing && (canEditCost || canReopen) && (
          <ActionMenu
            entityName={
              assignment.userName || assignment.userEmail || ""
            }
            onEdit={canEditCost ? openEditor : undefined}
            canEdit={canEditCost}
            canDelete={false}
            actions={rowActions}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {terminal && (
          <Badge className={taskStatusColors[assignment.status]}>
            {t(`projects.tasks.status.${assignment.status}`)}
          </Badge>
        )}
        <span
          aria-label={t("common.dueDate")}
          className="inline-flex items-center gap-1.5"
        >
          <CalendarDays className="h-3.5 w-3.5 shrink-0" />
          {occurrence}
        </span>
        {terminal && !editing && (
          <span
            aria-label={t("common.cost")}
            className="inline-flex items-center gap-1.5 tabular-nums"
          >
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <Money value={assignment.cost} />
          </span>
        )}
      </div>
      {editing && terminal
        ? closedForm
        : allowedStatuses
          ? openForm
          : terminal
            ? closedDetails
            : readOnlyDetails}
    </li>
  )
}
