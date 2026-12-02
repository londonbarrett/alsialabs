"use client"

import type { TaskWithAssignmentsDTO } from "@/actions/tasks/schemas"
import { selectTasks, type TasksVisibilityFilter } from "@/lib/tasks/list"
import type { TaskCardActions } from "@/lib/types"
import { Activity } from "react"
import { TasksTable } from "./tasks-table"

const VIEWS = ["open", "archived"] as const satisfies readonly TasksVisibilityFilter[]

interface TasksCardDesktopProps {
  tasks: TaskWithAssignmentsDTO[]
  filter: TasksVisibilityFilter
  hasVisibleTasks: boolean
  actions: TaskCardActions
}

/**
 * The desktop index: both visibility views stay mounted in `Activity` so a
 * filter switch never remounts their tables. Only the active one is visible.
 */
export function TasksCardDesktop({
  tasks,
  filter,
  hasVisibleTasks,
  actions,
}: TasksCardDesktopProps) {
  return (
    <div className={hasVisibleTasks ? "hidden md:block" : "hidden"}>
      {VIEWS.map((view) => {
        const viewTasks = selectTasks(tasks, view)
        return (
          <Activity
            key={view}
            name={`tasks-${view}`}
            mode={filter === view ? "visible" : "hidden"}
          >
            {viewTasks.length > 0 && (
              <TasksTable tasks={viewTasks} {...actions} />
            )}
          </Activity>
        )
      })}
    </div>
  )
}
