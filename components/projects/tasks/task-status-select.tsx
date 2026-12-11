"use client"

import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useTranslations } from "next-intl"
import type { TaskStatus } from "@/actions/tasks/schemas"

const taskStatusColors: Record<string, string> = {
  todo: "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-400",
  in_progress:
    "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
  in_review:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  blocked:
    "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  done: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  cancelled:
    "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
}

type TaskStatusSelectProps = {
  status: TaskStatus
  allowedStatuses: readonly TaskStatus[]
  onStatusChange: (status: TaskStatus) => void
  fullWidth?: boolean
  /** Ties the trigger to a visible FieldLabel. */
  id?: string
}

export function TaskStatusSelect({
  status,
  allowedStatuses,
  onStatusChange,
  fullWidth,
  id,
}: TaskStatusSelectProps) {
  const t = useTranslations()

  return (
    <Select
      value={status}
      onValueChange={(value: unknown) => {
        if (typeof value === "string" && value)
          onStatusChange(value as TaskStatus)
      }}
      items={allowedStatuses.map((s) => ({
        value: s,
        label: t(`projects.tasks.status.${s}`),
      }))}
    >
      <SelectTrigger
        id={id}
        className={fullWidth ? "w-full" : "h-7 w-35"}
      >
        <SelectValue>
          <Badge className={taskStatusColors[status]}>
            {t(`projects.tasks.status.${status}`)}
          </Badge>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {allowedStatuses.map((s) => (
          <SelectItem key={s} value={s}>
            <Badge className={taskStatusColors[s]}>
              {t(`projects.tasks.status.${s}`)}
            </Badge>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export { taskStatusColors }
