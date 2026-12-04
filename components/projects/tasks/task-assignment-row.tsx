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
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { isTerminalStatus } from "@/lib/util/project-roles"
import { formatAssignmentDueDate } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import {
  CalendarDays,
  Pencil,
  Save,
  Wallet,
} from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useCallback, useId, useState } from "react"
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
 * One occurrence of a task: who it belongs to, when it is due and what it
 * cost. An open row keeps a form on screen: status, cost and note are all
 * committed together by Save. A terminal row shows the status badge beside
 * the email; an owner/admin can open the same cost/note form with Edit and
 * leave it with Cancel. Terminal rows of repeating tasks never get a status
 * control — the server rejects their reopen.
 */
export function TaskAssignmentRow({
  task,
  assignment,
  onStatusChange,
}: TaskAssignmentRowProps) {
  const t = useTranslations()
  const locale = useLocale()
  const statusId = useId()
  const costId = useId()
  const commentId = useId()
  const [editing, setEditing] = useState(false)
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

  const { values, setField, isDirty, isSubmitting, save, cancel } =
    useAssignmentDetailsForm({
      projectId,
      taskId: task.id,
      assignmentId: assignment.id,
      cost: assignment.cost,
      comment: assignment.comment,
      status: assignment.status,
      terminal,
    })

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      void save().then((saved) => {
        if (saved) setEditing(false)
      })
    },
    [save]
  )

  const handleCancel = useCallback(() => {
    cancel()
    setEditing(false)
  }, [cancel])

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

  // An open row a collaborator cannot edit keeps the plain cost/note. A
  // closed row shows its cost beside the due date instead, and its last row
  // holds the note (when there is one) and the Reopen/Edit controls.
  const openReadOnlyDetails = (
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

  const closedDetails = (
    <div className="flex flex-col gap-2">
      {assignment.comment && (
        <span className="text-sm text-muted-foreground">
          {assignment.comment}
        </span>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {canReopen && (
          <Button variant="outline" size="sm" onClick={handleReopen}>
            {t("projects.tasks.reopen")}
          </Button>
        )}
        {canEditCost && !editing && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden="true" />
            {t("common.edit")}
          </Button>
        )}
      </div>
    </div>
  )

  const textFields = (
    <>
      <Field>
        <FieldLabel htmlFor={costId} className="w-full">
          {t("common.cost")}
        </FieldLabel>
        <MoneyInput
          id={costId}
          className="w-full"
          value={values.cost}
          onChange={(value) => setField("cost", value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={commentId} className="w-full">
          {t("common.comments")}
        </FieldLabel>
        <Input
          id={commentId}
          maxLength={2000}
          placeholder={t("common.comments")}
          className="w-full"
          value={values.comment}
          onChange={(event) => setField("comment", event.target.value)}
        />
      </Field>
    </>
  )

  const saveButton = (fullWidth: boolean) => (
    <Button
      type="submit"
      className={fullWidth ? "w-full" : "flex-1"}
      disabled={!isDirty || isSubmitting}
    >
      {isSubmitting ? <Spinner /> : <Save aria-hidden="true" />}
      {t("common.save")}
    </Button>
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
        {terminal && (
          <Badge className={taskStatusColors[assignment.status]}>
            {t(`projects.tasks.status.${assignment.status}`)}
          </Badge>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span aria-label={t("common.dueDate")} className="inline-flex items-center gap-1.5">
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
      {allowedStatuses ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel htmlFor={statusId} className="w-full">
                {t("common.status")}
              </FieldLabel>
              <TaskStatusSelect
                id={statusId}
                status={values.status}
                allowedStatuses={allowedStatuses}
                onStatusChange={(status) => setField("status", status)}
                fullWidth
              />
            </Field>
            {canEditCost && textFields}
            {saveButton(true)}
          </FieldGroup>
        </form>
      ) : editing ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <FieldGroup className="gap-3">{textFields}</FieldGroup>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={handleCancel}
            >
              {t("common.cancel")}
            </Button>
            {saveButton(false)}
          </div>
        </form>
      ) : terminal ? (
        closedDetails
      ) : (
        openReadOnlyDetails
      )}
    </li>
  )
}
