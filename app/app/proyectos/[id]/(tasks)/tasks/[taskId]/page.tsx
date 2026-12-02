import { TaskDetailRoute } from "@/components/projects/tasks/task-detail-route"
import { TasksCard } from "@/components/projects/tasks/tasks-card"

interface Props {
  params: Promise<{ id: string; taskId: string }>
}

/**
 * Full task detail route for direct visits and reloads: the index and the
 * detail mount once as siblings. On soft navigation the intercepted
 * `@modal` route renders the detail instead and this page stays unmounted.
 */
export default async function TaskDetailPage({ params }: Props) {
  const { taskId } = await params

  return (
    <>
      <TasksCard />
      <TaskDetailRoute taskId={taskId} />
    </>
  )
}