"use client"

import type {
  TaskAssignmentDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import { useHasPermission } from "@/components/common/permissions-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  selectTasks,
  type TasksVisibilityFilter,
} from "@/lib/tasks/list"
import type { TaskCardActions } from "@/lib/types"
import { isTerminalStatus } from "@/lib/util/project-roles"
import { resolveOptimisticWindow } from "@/lib/util/tasks"
import { useProjectContextState } from "@/stores/project-context/use-project-context-state"
import { useProjectTasksActions } from "@/stores/project-tasks/use-project-tasks-actions"
import { useProjectTasksState } from "@/stores/project-tasks/use-project-tasks-state"
import { ListTodo, Plus } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { ProjectTaskCommentsPanel } from "./project-task-comments-panel"
import { TaskDialog, type TaskFormValues } from "./task-dialog"
import { TasksCardDesktop } from "./tasks-card-desktop"
import { TasksCardMobile } from "./tasks-card-mobile"
import { TasksFilter } from "./tasks-filter"

export function TasksCard() {
  const t = useTranslations()
  const {
    projectId,
    project,
    members,
    currentUserId,
    isOwner,
    isAdmin,
  } = useProjectContextState()
  const canEditProject = useHasPermission("projects:edit")
  const canEdit = (isOwner || isAdmin) && canEditProject
  const { tasks } = useProjectTasksState()
  const {
    createTask,
    updateTask,
    deleteTask,
    archiveTask,
    unarchiveTask,
    updateTaskPriority,
  } = useProjectTasksActions()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<
    TaskWithAssignmentsDTO | undefined
  >()
  const [commentsTask, setCommentsTask] = useState<
    TaskWithAssignmentsDTO | undefined
  >()
  const [isCommentsOpen, setIsCommentsOpen] = useState(false)
  const [filter, setFilter] = useState<TasksVisibilityFilter>("open")
  const visibleTasks = selectTasks(tasks, filter)
  // New tasks are always open, so adding only belongs to the Open view.
  const canAdd = canEdit && filter === "open"

  const openNew = () => {
    setEditingTask(undefined)
    setDialogOpen(true)
  }

  const openEdit = (task: TaskWithAssignmentsDTO) => {
    setEditingTask(task)
    setDialogOpen(true)
  }

  const handleOpenChange = (open: boolean) => {
    setDialogOpen(open)
    if (!open) setEditingTask(undefined)
  }

  // Shared by both presentations so they behave identically — only the
  // tasks they render and how they render them differ.
  const actions: TaskCardActions = {
    onPriorityChange: (taskId: string, priority) =>
      updateTaskPriority(projectId, taskId, priority),
    onDelete: (taskId: string) => deleteTask(projectId, taskId),
    onEdit: openEdit,
    onArchive: (taskId: string, closeAs: "done" | "cancelled") =>
      archiveTask(projectId, taskId, closeAs),
    onUnarchive: (taskId: string) => unarchiveTask(projectId, taskId),
    onComments: (task: TaskWithAssignmentsDTO) => {
      setCommentsTask(task)
      setIsCommentsOpen(true)
    },
  }

  function buildOptimisticTask(
    data: TaskFormValues,
    editing: TaskWithAssignmentsDTO | undefined
  ): TaskWithAssignmentsDTO {
    const tempId = editing?.id ?? `temp-${Date.now()}`
    // The form submits wall-clock date keys, not instants: resolve them in the
    // project zone so the optimistic row matches what the action will persist.
    const startDate = resolveOptimisticWindow(
      data.startDate,
      data.startTime,
      project.timeZone,
      Boolean(data.recurrence)
    )
    const endDate = resolveOptimisticWindow(
      data.endDate,
      data.endTime,
      project.timeZone
    )

    const assignments: TaskAssignmentDTO[] = data.assigneeIds.map(
      (userId, index) => {
        const member = members.find((m) => m.userId === userId)
        const existing = editing?.assignments.find(
          (a) => a.userId === userId
        )
        return {
          id: existing?.id ?? `temp-assignment-${tempId}-${index}`,
          taskId: tempId,
          userId,
          userName: member?.userName ?? existing?.userName ?? null,
          userEmail: member?.userEmail ?? existing?.userEmail ?? null,
          userImage: member?.userImage ?? existing?.userImage ?? null,
          status: existing?.status ?? "todo",
          comment: existing?.comment ?? null,
          // A task default change never rewrites an existing assignment.
          cost: existing?.cost ?? (data.cost || "0"),
          startDate: existing?.startDate ?? startDate,
          endDate: existing?.endDate ?? endDate,
          timeZone: project.timeZone,
          startTime: data.startTime || null,
        }
      }
    )

    const optimisticTask: TaskWithAssignmentsDTO = {
      id: tempId,
      projectId,
      name: data.name,
      description: data.description || null,
      priority: data.priority as TaskWithAssignmentsDTO["priority"],
      cost: data.cost || "0",
      // The total is a server aggregate over closed assignments only: an
      // optimistic row must never derive it from its own (open) rows.
      totalCost: editing?.totalCost ?? 0,
      startDate,
      endDate,
      // The form owns the schedule it just submitted — taking it from
      // `editingTask` showed a freshly created repeating task as plain
      // (and made an immediate re-edit open with the window).
      recurrence: data.recurrence,
      interval: Number(data.interval) || 1,
      daysOfWeek: data.daysOfWeek.length > 0 ? data.daysOfWeek : null,
      startTime: data.startTime || null,
      endTime: data.endTime || null,
      archived: editing?.archived ?? false,
      createdAt: editing?.createdAt ?? new Date(),
      updatedAt: new Date(),
      assignments,
      assigneeIds: data.assigneeIds,
      commentCount: editing
        ? (tasks.find((t) => t.id === editing.id)?.commentCount ?? 0)
        : 0,
      // Momentary approximation while the optimistic row is on screen:
      // the server's true total (rows behind Load More included)
      // replaces it on the create/update commit.
      closedCount: assignments.filter((a) => isTerminalStatus(a.status))
        .length,
      // Carry the last server verdict until the commit refetch recomputes it.
      overdue: editing?.overdue ?? false,
    }

    return optimisticTask
  }

  function handleTaskSubmit(data: TaskFormValues) {
    setEditingTask(undefined)
    setDialogOpen(false)

    const optimisticTask = buildOptimisticTask(data, editingTask)

    if (editingTask) {
      updateTask({
        projectId,
        taskId: editingTask.id,
        values: data,
        optimisticTask,
        unassignAs: data.unassignAs,
      })
    } else {
      createTask({ projectId, values: data, optimisticTask })
    }
  }

  return (
    <Card className="flex-1 rounded-none bg-transparent py-0 shadow-none ring-0 md:rounded-xl md:bg-card md:py-(--card-spacing) md:shadow-xs md:ring-1 md:ring-foreground/10">
      <CardHeader className="px-0 md:px-(--card-spacing)">
        <CardTitle className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <span className="col-start-1 hidden items-center gap-2 md:flex">
            <ListTodo className="h-4 w-4" />
            {t("common.tasks")}
          </span>
          {tasks.length > 0 && (
            <div className="col-start-2 flex justify-center">
              <TasksFilter value={filter} onChange={setFilter} />
            </div>
          )}
          <div className="col-start-3 flex justify-end">
            {canAdd && (
              <Button onClick={openNew} size="sm" className="hidden md:inline-flex">
                <Plus data-icon="inline-start" />
                {t("projects.tasks.addTask")}
              </Button>
            )}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-0 md:px-(--card-spacing)">
        {/*
         * One shared empty state: a per-presentation copy would put the
         * text in the DOM twice (the hidden copy included) and break
         * text-based locators.
         */}
        {visibleTasks.length === 0 && (
          <div
            data-slot="tasks-empty"
            className="flex flex-1 flex-col items-center gap-3 pt-8 text-center"
          >
            <p className="text-sm text-muted-foreground">
              {filter === "archived"
                ? t("projects.tasks.noArchived")
                : t("projects.tasks.noTasks")}
            </p>
            {canAdd && (
              <Button onClick={openNew} size="sm">
                <Plus data-icon="inline-start" />
                {t("projects.tasks.addTask")}
              </Button>
            )}
          </div>
        )}
        <TasksCardDesktop
          tasks={tasks}
          filter={filter}
          hasVisibleTasks={visibleTasks.length > 0}
          actions={actions}
        />
        <TasksCardMobile
          tasks={visibleTasks}
          canAdd={canAdd}
          onAdd={openNew}
          actions={actions}
        />
      </CardContent>

      <TaskDialog
        task={editingTask}
        open={dialogOpen}
        onOpenChange={handleOpenChange}
        onSubmit={handleTaskSubmit}
      />

      <ProjectTaskCommentsPanel
        key={commentsTask?.id ?? "empty"}
        task={commentsTask}
        open={isCommentsOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsCommentsOpen(false)
            setTimeout(() => setCommentsTask(undefined), 300)
          }
        }}
        currentUserId={currentUserId}
        isOwner={isOwner || isAdmin}
      />
    </Card>
  )
}
