import { getExpenseCategories } from "@/actions/expenses"
import { ExpenseAssignmentsRoute } from "@/components/projects/expenses/expense-assignments-route"
import { ProjectExpenses } from "@/components/projects/expenses/project-expenses"
import { loadExpenseAssignmentPage } from "@/components/projects/expenses/load-expense-assignment-page"
import { unwrapResponse } from "@/lib/util/unwrap"

type Props = {
  params: Promise<{ id: string; taskId: string }>
}

/**
 * Full spending-panel route for direct visits and reloads. On soft
 * navigation from the index, the intercepted `@modal` route renders the
 * panel instead while this page stays unmounted.
 */
export default async function ExpenseAssignmentsPage({ params }: Props) {
  const { id, taskId } = await params
  // Passed as a promise so the sheet opens before the query resolves and the
  // assignments stream into it under Suspense.
  const assignmentPagePromise = loadExpenseAssignmentPage(id, taskId)

  return (
    <>
      <ProjectExpenses
        categories={unwrapResponse(await getExpenseCategories())}
      />
      <ExpenseAssignmentsRoute
        taskId={taskId}
        assignmentPagePromise={assignmentPagePromise}
      />
    </>
  )
}
