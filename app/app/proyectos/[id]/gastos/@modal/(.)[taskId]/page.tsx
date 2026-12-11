import { ExpenseAssignmentsRoute } from "@/components/projects/expenses/expense-assignments-route"
import { loadExpenseAssignmentPage } from "@/components/projects/expenses/load-expense-assignment-page"

type Props = {
  params: Promise<{ id: string; taskId: string }>
}

/**
 * Intercepts client-side navigation to a task's spending panel: only the
 * sheet renders in the slot while the expenses index stays mounted in the
 * shared layout.
 */
export default async function InterceptedExpenseAssignmentsPage({
  params,
}: Props) {
  const { id, taskId } = await params
  const assignmentPagePromise = loadExpenseAssignmentPage(id, taskId)

  return (
    <ExpenseAssignmentsRoute
      taskId={taskId}
      assignmentPagePromise={assignmentPagePromise}
    />
  )
}
