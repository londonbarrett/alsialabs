import { TaskDetailRoute } from "@/components/projects/tasks/task-detail-route"

interface Props {
  params: Promise<{ id: string; taskId: string }>
}

/**
 * Intercepts client-side navigation to the task detail route: only the
 * detail renders in the slot while the index stays mounted in `children`.
 */
export default async function InterceptedTaskDetailPage({ params }: Props) {
  const { taskId } = await params

  return <TaskDetailRoute taskId={taskId} />
}