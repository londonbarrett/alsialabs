import { ProjectTasksProvider } from "@/components/projects/tasks/project-tasks-provider"
import { getTasks } from "@/actions/tasks"
import { unwrapResponse } from "@/lib/util/unwrap"

interface Props {
  children: React.ReactNode
  modal: React.ReactNode
  params: Promise<{ id: string }>
}

/**
 * Shared layout for the tasks index and the task detail route. It fetches
 * the tasks once and mounts the optimistic store so both pages — and the
 * intercepted `@modal` slot — read the same state. `ProjectView` stays in
 * the parent `[id]` layout; this one only adds the store and the slot.
 */
export default async function TasksLayout({ children, modal, params }: Props) {
  const { id } = await params
  const tasks = unwrapResponse(await getTasks({ projectId: id }))

  return (
    <ProjectTasksProvider tasks={tasks}>
      {children}
      {modal}
    </ProjectTasksProvider>
  )
}