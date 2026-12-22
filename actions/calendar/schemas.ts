import { TASK_PRIORITIES, TASK_STATUSES } from "@/lib/drizzle/schema"
import { z } from "zod"

// ---------- Input schemas ----------

export const CalendarRangeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
})

export type CalendarRangeDTO = z.infer<typeof CalendarRangeSchema>

// ---------- Response schemas ----------

export const CalendarAssignmentSchema = z.object({
  assignmentId: z.string(),
  taskId: z.string(),
  taskName: z.string(),
  status: z.enum(TASK_STATUSES),
  priority: z.enum(TASK_PRIORITIES).nullable(),
  // View columns come back as raw driver strings; coerce them to Dates.
  startDate: z.coerce.date().nullable(),
  endDate: z.coerce.date().nullable(),
  /** IANA zone of the owning project — the zone this instant is displayed in. */
  timeZone: z.string(),
  /** The view's wall-clock start time; `null` is the authoritative all-day flag. */
  startTime: z.string().nullable(),
  /** Calendar date (`YYYY-MM-DD`) of `startDate` in the project's zone, computed server-side. */
  dateKey: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  projectColor: z.string(),
  projectOwnerName: z.string().nullable(),
  userId: z.string().nullable(),
  userName: z.string().nullable(),
  userImage: z.string().nullable(),
  comment: z.string().nullable(),
  commentCount: z.number(),
  recurrence: z.enum(["daily", "weekly"]).nullable(),
  /** True when computed from the task schedule: no assignment row exists yet. */
  projected: z.boolean().default(false),
})

export type CalendarAssignmentDTO = z.infer<
  typeof CalendarAssignmentSchema
>

/** One assignee of a calendar task schedule, as shown on projected events. */
export const CalendarTaskAssigneeSchema = z.object({
  userId: z.string(),
  userName: z.string().nullable(),
  userImage: z.string().nullable(),
})

export type CalendarTaskAssigneeDTO = z.infer<
  typeof CalendarTaskAssigneeSchema
>

/**
 * A task schedule loaded once with the calendar page. Dates travel as
 * project-zone calendar keys (`YYYY-MM-DD`) plus wall-clock times so the
 * client can expand future occurrences for any visible period instantly,
 * without Temporal. `assignees` holds only the people the caller may see
 * on the task's events.
 */
export const CalendarTaskSchema = z.object({
  taskId: z.string(),
  taskName: z.string(),
  priority: z.enum(TASK_PRIORITIES).nullable(),
  recurrence: z.enum(["daily", "weekly"]).nullable(),
  interval: z.number(),
  daysOfWeek: z.array(z.string()),
  startKey: z.string().nullable(),
  endKey: z.string().nullable(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  archived: z.boolean(),
  timeZone: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  projectColor: z.string(),
  projectOwnerName: z.string().nullable(),
  commentCount: z.number(),
  assignees: z.array(CalendarTaskAssigneeSchema),
})

export type CalendarTaskDTO = z.infer<typeof CalendarTaskSchema>
