import { TasksCard } from "@/components/projects/tasks/tasks-card"

/**
 * The tasks index. The store provider lives in the `(tasks)` layout so
 * the detail route shares it; this page only renders the card.
 */
export default function TasksPage() {
  return <TasksCard />
}