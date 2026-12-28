"use client"

import type {
  TaskAssignmentHistoryDTO,
  TaskStatus,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import { TaskDetailContent } from "./task-detail-content"

type TaskDetailPanelProps = {
  /** Controls the sheet so it plays its exit animation instead of unmounting. */
  open: boolean
  task: TaskWithAssignmentsDTO
  assignmentPagePromise: Promise<TaskAssignmentHistoryDTO>
  onClose: () => void
  onStatusChange: (
    taskId: string,
    assignmentId: string,
    status: TaskStatus
  ) => void
}

/**
 * The task detail as a sliding panel: a sheet from the right on desktop,
 * one from the bottom on a phone. `useIsMobile` reports `false` on the
 * server and on the first client render, so the desktop sheet is what the
 * server renders and the mobile one takes over once the viewport is known.
 */
export function TaskDetailPanel({
  open,
  task,
  assignmentPagePromise,
  onClose,
  onStatusChange,
}: TaskDetailPanelProps) {
  const isMobile = useIsMobile()

  return (
    <Sheet
      open={open}
      onOpenChange={(next: boolean) => {
        if (!next) onClose()
      }}
    >
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={
          isMobile
            ? "max-h-[85vh] overflow-y-auto gap-2 rounded-t-xl"
            : // The Sheet's own right-side classes carry the
              // `data-[side=right]:` prefix, and that base class wins the
              // cascade over a plain `sm:max-w-*`. Repeating the prefix
              // makes both a tailwind-merge conflict — the caller's width
              // is the later class, so it is the one that survives — and
              // keeps the override scoped to the right-side sheet.
              "data-[side=right]:sm:max-w-md data-[side=right]:lg:max-w-lg overflow-y-auto gap-2"
        }
      >
        <TaskDetailContent
          task={task}
          assignmentPagePromise={assignmentPagePromise}
          onStatusChange={onStatusChange}
        />
      </SheetContent>
    </Sheet>
  )
}
