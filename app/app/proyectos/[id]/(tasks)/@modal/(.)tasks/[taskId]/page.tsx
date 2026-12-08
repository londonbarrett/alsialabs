import { loadTaskAssignmentPage } from "@/components/projects/tasks/load-task-assignment-page"
import { TaskDetailRoute } from "@/components/projects/tasks/task-detail-route"

interface Props {
  params: Promise<{ id: string; taskId: string }>
}

/**
 * Intercepts client-side navigation to the task detail route: only the
 * detail renders in the slot while the index stays mounted in `children`.
 */
export default async function InterceptedTaskDetailPage({ params }: Props) {
  const { id, taskId } = await params
  const assignmentPagePromise = loadTaskAssignmentPage(id, taskId)

  return (
    <TaskDetailRoute
      taskId={taskId}
      assignmentPagePromise={assignmentPagePromise}
    />
  )
}