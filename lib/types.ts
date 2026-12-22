/**
 * Shared app types.
 *
 * Rule of thumb: a type used in several places belongs here. Exceptions:
 * `ComponentProps` stay with their component, and DTOs stay next to their
 * schemas in `actions/<domain>/schemas.ts`.
 */

import type { ExpenseWithCategoryDTO } from "@/actions/expenses/schemas"
import type { ProjectInvoiceDTO } from "@/actions/invoices/schemas"
import type {
  TaskPriorityDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import type { LucideIcon } from "lucide-react"

/** Project roles, as resolved by `resolveProjectAccess` and checked by the capability helpers in `lib/util/project-roles.ts`. */
export type ProjectRole = "owner" | "admin" | "collaborator"

/** Whether a caller may touch a project, and in what role. */
export type ProjectAccess = {
  hasAccess: boolean
  role: ProjectRole | null
}

/** App-level metadata carried by calendar events. */
export type CalendarEventAssignee = {
  name: string | null
  image: string | null
  status: string
  comment: string | null
}

export type CalendarEventMeta = {
  kind?: "task"
  taskId?: string
  projectId?: string
  projectName?: string
  projectOwnerName?: string | null
  priority?: string | null
  status?: string
  assigneeName?: string | null
  commentCount?: number
  recurrence?: string | null
  /** Project zone this event is placed and labelled in. */
  timeZone?: string
  /** View wall-clock start time; `null` is the all-day flag. */
  startTime?: string | null
  startDateIso?: string | null
  endDateIso?: string | null
  /** True when every assignment behind this event was projected from a task schedule. */
  projected?: boolean
  assignees?: CalendarEventAssignee[]
}

/**
 * The submit contract `ReminderDialog` `components/clients/reminder-dialog.tsx`
 * requires. Shared by the timeline and reminders submit handlers, which differ
 * only in the store they write to.
 */
export type ReminderSubmitData = {
  clientId: string
  description: string
  remindAt: string
  /**
   * Only the reminders list needs it — that row renders the client name, so a
   * temp row has to carry one. The timeline derives the client from the page it
   * is on and has no name to hand over.
   */
  clientName?: string
}

/**
 * The contract a mutation handler hands back to a form/dialog: success plus an
 * optional translated error and server field errors. A handler returns this
 * only when its caller consumes the outcome; otherwise it returns `void`. The
 * invoice and reminder hooks return it (`InvoiceForm` renders `fieldErrors`,
 * `ReminderDialog` toasts `success`/`error`); everything else is
 * fire-and-forget. Produced by `useSettle` `hooks/use-settle.ts`.
 */
export type SettleResult = {
  success: boolean
  error?: string
  fieldErrors?: Record<string, string[] | undefined>
}

/** A person shown in a task's assignee column: resolved from an assignment row or a project member. */
export type TaskAssigneeIdentity = {
  userId: string
  userName: string | null
  userEmail: string | null
  userImage: string | null
}

/**
 * One row action, shared by the inline icon buttons (desktop) and the dropdown
 * items (mobile) rendered by `ActionMenu`. `label` is the short tooltip label,
 * not a sentence about the entity.
 */
/** Row callbacks shared by the desktop table and mobile list presentations. */
export type TaskCardActions = {
  onPriorityChange: (taskId: string, priority: TaskPriorityDTO) => void
  onDelete: (taskId: string) => Promise<void>
  onEdit: (task: TaskWithAssignmentsDTO) => void
  onArchive: (taskId: string, closeAs: "done" | "cancelled") => void
  onUnarchive: (taskId: string) => void
  onComments: (task: TaskWithAssignmentsDTO) => void
}

/** One row of the expenses index, shared by its desktop table and mobile list. */
export type ExpenseRow =
  | {
      key: string
      type: "task"
      task: TaskWithAssignmentsDTO
      date: string
      sortDate: string
    }
  | {
      key: string
      type: "expense"
      expense: ExpenseWithCategoryDTO
      date: string
      sortDate: string
    }
  | {
      key: string
      type: "invoice"
      invoice: ProjectInvoiceDTO
      date: string
      sortDate: string
    }

/** Row callbacks shared by the desktop table and mobile list presentations. */
export type ExpenseCardActions = {
  onEditExpense: (expense: ExpenseWithCategoryDTO) => void
  onDeleteExpense: (expenseId: string) => void
  onUnbindRequest: (invoice: ProjectInvoiceDTO) => void
}

export type MenuAction = {
  key: string
  label: string
  icon: LucideIcon
  /** Exactly one of `onClick` (button) or `href` (link) should be provided. */
  onClick?: () => void
  /** Renders the action as a real link, so open-in-new-tab and copy-link work. */
  href?: string
  destructive?: boolean
}
