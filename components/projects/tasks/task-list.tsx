"use client"

import type { TaskWithAssignmentsDTO } from "@/actions/tasks/schemas"
import { useCallback, useState } from "react"
import { TaskArchiveDialog } from "./task-archive-dialog"
import { TaskListItem } from "./task-list-item"

interface TaskListProps {
  tasks: TaskWithAssignmentsDTO[]
  onDelete: (taskId: string) => Promise<void>
  onEdit: (task: TaskWithAssignmentsDTO) => void
  onArchive: (taskId: string, closeAs: "done" | "cancelled") => void
  onUnarchive: (taskId: string) => void
  onComments: (task: TaskWithAssignmentsDTO) => void
}

/** The project tasks list: one row per task, all sharing one archive dialog. */
export function TaskList({
  tasks,
  onDelete,
  onEdit,
  onArchive,
  onUnarchive,
  onComments,
}: TaskListProps) {
  const [archivingTaskId, setArchivingTaskId] = useState<string | null>(null)

  const handleArchive = useCallback(
    (taskId: string, closeAs: "done" | "cancelled") => {
      onArchive(taskId, closeAs)
      setArchivingTaskId(null)
    },
    [onArchive]
  )
  const handleDialogArchive = useCallback(
    (closeAs: "done" | "cancelled") => {
      if (archivingTaskId) handleArchive(archivingTaskId, closeAs)
    },
    [archivingTaskId, handleArchive]
  )
  const handleArchiveCancel = useCallback(
    () => setArchivingTaskId(null),
    []
  )

  return (
    <>
      <div className="divide-y rounded-md border">
        {tasks.map((task) => (
          <TaskListItem
            key={task.id}
            task={task}
            onDelete={onDelete}
            onEdit={onEdit}
            onUnarchive={onUnarchive}
            onComments={onComments}
            onArchiveRequest={setArchivingTaskId}
            onArchiveDirect={(taskId) => handleArchive(taskId, "cancelled")}
          />
        ))}
      </div>
      <TaskArchiveDialog
        open={archivingTaskId !== null}
        onArchive={handleDialogArchive}
        onCancel={handleArchiveCancel}
      />
    </>
  )
}
