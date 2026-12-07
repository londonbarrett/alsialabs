"use client"

import type { TaskWithAssignmentsDTO } from "@/actions/tasks/schemas"
import { selectTasks, type TasksVisibilityFilter } from "@/lib/tasks/list"
import type { TaskCardActions } from "@/lib/types"
import { TasksTable } from "./tasks-table"

interface TasksCardDesktopProps {
  tasks: TaskWithAssignmentsDTO[]
  filter: TasksVisibilityFilter
  hasVisibleTasks: boolean
  actions: TaskCardActions
}

/** The desktop index: the active visibility view as a presentational table. */
export function TasksCardDesktop({
  tasks,
  filter,
  hasVisibleTasks,
  actions,
}: TasksCardDesktopProps) {
  const viewTasks = selectTasks(tasks, filter)

  return (
    <div className={hasVisibleTasks ? "hidden md:block" : "hidden"}>
      {viewTasks.length > 0 && <TasksTable tasks={viewTasks} {...actions} />}
    </div>
  )
}
