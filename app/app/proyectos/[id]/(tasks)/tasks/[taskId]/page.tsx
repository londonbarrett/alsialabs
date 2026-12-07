import { loadTaskAssignmentPage } from "@/components/projects/tasks/load-task-assignment-page"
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
  const { id, taskId } = await params
  // Passed as a promise so the client can open the sheet immediately and
  // stream the assignments into it under Suspense.
  const assignmentPagePromise = loadTaskAssignmentPage(id, taskId)

  return (
    <>
      <TasksCard />
      <TaskDetailRoute
        taskId={taskId}
        assignmentPagePromise={assignmentPagePromise}
      />
    </>
  )
}