"use client"

import type { TaskAssignmentDTO, TaskStatus } from "@/actions/tasks/schemas"
import { MoneyInput } from "@/components/common/money-input"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { isTerminalStatus } from "@/lib/util/project-roles"
import { Save } from "lucide-react"
import { useTranslations } from "next-intl"
import { useCallback, useId } from "react"
import { TaskStatusSelect } from "./task-status-select"
import { useAssignmentDetailsForm } from "./use-assignment-details-form"

interface BaseProps {
  projectId: string
  taskId: string
  assignment: TaskAssignmentDTO
  /** Edit-session id owned by the row; stale saves must not revert this form. */
  session: number
  isCurrentSession: (session: number) => boolean
  onSaved?: (saved: Pick<TaskAssignmentDTO, "id" | "cost" | "comment">) => void
  onDone?: () => void
}

type AssignmentDetailsFormProps = BaseProps &
  (
    | {
        mode: "open"
        statusOptions: readonly TaskStatus[]
        canEditCost: boolean
      }
    | { mode: "closed" }
  )

/**
 * The labelled inline form for one assignment. Owns its field ids, handlers
 * and the optimistic close; all values and mutations come from the
 * colocated `useAssignmentDetailsForm` hook. `TaskAssignmentRow` only decides
 * when each variant is shown.
 */
export function AssignmentDetailsForm(props: AssignmentDetailsFormProps) {
  const {
    projectId,
    taskId,
    assignment,
    session,
    isCurrentSession,
    onSaved,
    onDone,
  } = props
  const t = useTranslations()
  const statusId = useId()
  const costId = useId()
  const commentId = useId()
  const {
    values,
    setField,
    isDirty,
    isSubmitting,
    save,
    getDraft,
    cancel,
  } = useAssignmentDetailsForm({
    projectId,
    taskId,
    assignmentId: assignment.id,
    cost: assignment.cost,
    comment: assignment.comment,
    status: assignment.status,
    terminal: isTerminalStatus(assignment.status),
    session,
    isCurrentSession,
  })

  const handleSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const draft = getDraft()
      const previous = {
        id: assignment.id,
        cost: assignment.cost,
        comment: assignment.comment,
      }
      // Show the typed values and leave the form before the request settles.
      onSaved?.({
        id: assignment.id,
        cost: draft.cost,
        comment: draft.comment,
      })
      onDone?.()
      void save().then((saved) => {
        if (!saved && isCurrentSession(session)) onSaved?.(previous)
      })
    },
    [getDraft, assignment, onSaved, onDone, save, isCurrentSession, session]
  )

  const handleCancel = useCallback(() => {
    cancel()
    onDone?.()
  }, [cancel, onDone])

  const costField = (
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
  )

  const commentField = (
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

  if (props.mode === "closed") {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <FieldGroup className="gap-3">
          {costField}
          {commentField}
        </FieldGroup>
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
    )
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel htmlFor={statusId} className="w-full">
            {t("common.status")}
          </FieldLabel>
          <TaskStatusSelect
            id={statusId}
            status={values.status}
            allowedStatuses={props.statusOptions}
            onStatusChange={(status) => setField("status", status)}
            fullWidth
          />
        </Field>
        {props.canEditCost && (
          <>
            {costField}
            {commentField}
          </>
        )}
        {saveButton(true)}
      </FieldGroup>
    </form>
  )
}
