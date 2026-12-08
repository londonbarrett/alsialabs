"use client"

import type { TaskStatus } from "@/actions/tasks/schemas"
import { useProjectTasksActions } from "@/stores/project-tasks/use-project-tasks-actions"
import { useCallback, useEffect, useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"

interface AssignmentDetailsValues {
  cost: string
  comment: string
  status: TaskStatus
}

/** Values the row has agreed are saved, used to gate prop adoption. */
type AcceptedBaseline = AssignmentDetailsValues

/**
 * The server reads a decimal(12,2) cost back as "150.00" when "150" was
 * written. Compare numerically so that formatting difference is not mistaken
 * for a genuinely new server value.
 */
function sameCost(a: string, b: string): boolean {
  if (a === b) return true
  const left = Number(a)
  const right = Number(b)
  return (
    a.trim() !== "" &&
    b.trim() !== "" &&
    Number.isFinite(left) &&
    Number.isFinite(right) &&
    left === right
  )
}

function sameBaseline(a: AcceptedBaseline, b: AcceptedBaseline): boolean {
  return (
    sameCost(a.cost, b.cost) &&
    a.comment === b.comment &&
    a.status === b.status
  )
}

export interface UseAssignmentDetailsFormParams {
  projectId: string
  taskId: string
  assignmentId: string
  cost: string
  comment: string | null
  status: TaskStatus
  terminal: boolean
  /** Edit-session id from the row; stale sessions cannot change the form. */
  session?: number
  isCurrentSession?: (session: number) => boolean
}

interface UseAssignmentDetailsFormResult {
  values: AssignmentDetailsValues
  setField(name: "cost" | "comment" | "status", value: string): void
  isDirty: boolean
  isSubmitting: boolean
  save(): Promise<AssignmentDetailsValues | null>
  /** Current draft, for optimistic UI before the request settles. */
  getDraft(): AssignmentDetailsValues
  cancel(): void
}

/**
 * Owns the draft status, cost and note for one assignment row. One Save
 * commits whichever fields changed: status through the status action (so
 * the repeat cascade stays server-side), then cost and note through the
 * details action — in that order, so a closing row's cost delta is computed
 * from the value it will have once it is terminal.
 *
 * Server props are adopted only while the draft is clean and idle. `run()`
 * pends optimistically, so the row can re-render with the typed values before
 * the request settles; adopting those props unconditionally would erase the
 * manager's text when a failed save discards the pend. After a successful
 * save the accepted baseline moves to the submitted values, but a fetched
 * history row keeps its stale props forever — so props are ignored until they
 * actually advance to those saved values.
 */
export function useAssignmentDetailsForm({
  projectId,
  taskId,
  assignmentId,
  cost,
  comment,
  status,
  terminal,
  session = 0,
  isCurrentSession = () => true,
}: UseAssignmentDetailsFormParams): UseAssignmentDetailsFormResult {
  const { updateAssignment, updateAssignmentStatus } =
    useProjectTasksActions()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const {
    control,
    setValue,
    getValues,
    reset,
    formState: { isDirty },
  } = useForm<AssignmentDetailsValues>({
    defaultValues: { cost, comment: comment ?? "", status },
  })
  const values = useWatch({ control }) as AssignmentDetailsValues

  const acceptedRef = useRef<AcceptedBaseline>({
    cost,
    comment: comment ?? "",
    status,
  })
  // Set on success when the row's props have not advanced yet; cleared once
  // they reach the saved values. While set, no prop may overwrite the form.
  const awaitingPropsRef = useRef(false)

  useEffect(() => {
    // The failed-save guard: `run()` discards its optimistic pend while the
    // draft stays dirty, so reverted props must never be adopted here.
    if (isDirty || isSubmitting) return

    const incoming = { cost, comment: comment ?? "", status }
    if (awaitingPropsRef.current) {
      // The row has caught up to the values we saved; normal adoption resumes.
      if (sameBaseline(incoming, acceptedRef.current)) {
        awaitingPropsRef.current = false
      }
      return
    }
    if (sameBaseline(incoming, acceptedRef.current)) return
    acceptedRef.current = incoming
    reset(incoming)
  }, [cost, comment, status, isDirty, isSubmitting, reset])

  const setField = useCallback(
    (
      name: keyof AssignmentDetailsValues,
      value: AssignmentDetailsValues[keyof AssignmentDetailsValues]
    ) => {
      setValue(name, value, { shouldDirty: true })
    },
    [setValue]
  )

  const getDraft = useCallback(() => getValues(), [getValues])

  const cancel = useCallback(() => {
    setIsSubmitting(false)
    awaitingPropsRef.current = false
    reset(acceptedRef.current)
  }, [reset])

  // One explicit Save for the draft: status first (it may spawn a
  // successor), then the two text fields. An unchanged field is left alone.
  const save = useCallback(async (): Promise<AssignmentDetailsValues | null> => {
    if (isSubmitting) return null
    setIsSubmitting(true)
    try {
      const submitted = getValues()
      const statusChanged = submitted.status !== status
      const detailsChanged =
        !sameCost(submitted.cost, cost) ||
        submitted.comment !== (comment ?? "")

      if (statusChanged) {
        await updateAssignmentStatus(
          projectId,
          taskId,
          assignmentId,
          submitted.status
        )
      }
      if (detailsChanged) {
        const result = await updateAssignment(
          projectId,
          taskId,
          assignmentId,
          submitted.cost,
          submitted.comment,
          cost,
          terminal
        )
        if (!result.success) return null
      }

      // A newer edit session opened while this save was in flight: its
      // draft and baseline must be left alone.
      if (!isCurrentSession(session)) return null

      // The props captured here are pre-save. If they still equal the old
      // baseline, hold them back until they advance to the saved values.
      awaitingPropsRef.current = sameBaseline(
        { cost, comment: comment ?? "", status },
        acceptedRef.current
      )
      acceptedRef.current = { ...submitted }
      reset(submitted)
      return { ...submitted }
    } finally {
      if (isCurrentSession(session)) setIsSubmitting(false)
    }
  }, [
    isSubmitting,
    getValues,
    updateAssignment,
    updateAssignmentStatus,
    projectId,
    taskId,
    assignmentId,
    cost,
    comment,
    status,
    terminal,
    session,
    isCurrentSession,
    reset,
  ])

  return { values, setField, isDirty, isSubmitting, save, getDraft, cancel }
}
