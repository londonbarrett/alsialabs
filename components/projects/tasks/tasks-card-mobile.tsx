"use client"

import type { TaskWithAssignmentsDTO } from "@/actions/tasks/schemas"
import { Button } from "@/components/ui/button"
import type { TaskCardActions } from "@/lib/types"
import { Plus } from "lucide-react"
import { useTranslations } from "next-intl"
import { TaskList } from "./task-list"

interface TasksCardMobileProps {
  tasks: TaskWithAssignmentsDTO[]
  canEdit: boolean
  onAdd: () => void
  actions: TaskCardActions
}

/** The mobile index: the task list plus the bottom add-task control. */
export function TasksCardMobile({
  tasks,
  canEdit,
  onAdd,
  actions,
}: TasksCardMobileProps) {
  const t = useTranslations()

  return (
    <>
      <div
        className={
          tasks.length === 0
            ? "hidden"
            : "relative flex flex-1 flex-col pb-16 md:hidden"
        }
      >
        {tasks.length > 0 && (
          <TaskList
            tasks={tasks}
            onDelete={actions.onDelete}
            onEdit={actions.onEdit}
            onArchive={actions.onArchive}
            onUnarchive={actions.onUnarchive}
            onComments={actions.onComments}
          />
        )}
        {canEdit && tasks.length > 0 && (
          <button
            type="button"
            data-slot="add-task-label"
            onClick={onAdd}
            className="absolute right-20 bottom-8 text-base font-medium text-primary"
          >
            {t("projects.tasks.addTask")}
          </button>
        )}
      </div>

      {/* The empty state owns the add control; no floating CTA then. */}
      {canEdit && tasks.length > 0 && (
        <Button
          aria-label={t("projects.tasks.addTask")}
          onClick={onAdd}
          size="icon"
          className="fixed right-6 bottom-4 z-40 size-14 rounded-full shadow-lg md:hidden"
        >
          <Plus data-icon />
        </Button>
      )}
    </>
  )
}
