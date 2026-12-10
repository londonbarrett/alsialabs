import { getExpensesByProjectId } from "@/actions/expenses"
import { getProjectInvoices } from "@/actions/invoices"
import { getTasks } from "@/actions/tasks"
import { ExpensesProvider } from "@/components/projects/expenses/expenses-provider"
import { ProjectTasksProvider } from "@/components/projects/tasks/project-tasks-provider"
import { unwrapResponse } from "@/lib/util/unwrap"

type Props = {
  children: React.ReactNode
  /** Intercepted spending panel, sharing the index's stores. */
  modal: React.ReactNode
  params: Promise<{ id: string }>
}

/**
 * One expenses store for the index, the full detail route and the intercepted
 * panel — a cost saved in the sheet must show up in the row underneath it.
 */
export default async function ExpensesLayout({
  children,
  modal,
  params,
}: Props) {
  const { id } = await params
  const [expenses, tasksResult, invoicesResult] = await Promise.all([
    getExpensesByProjectId({ projectId: id }),
    getTasks({ projectId: id }),
    getProjectInvoices({ projectId: id }),
  ])

  return (
    <ExpensesProvider
      expenses={unwrapResponse(expenses)}
      invoices={unwrapResponse(invoicesResult)}
    >
      <ProjectTasksProvider tasks={unwrapResponse(tasksResult)}>
        {children}
        {modal}
      </ProjectTasksProvider>
    </ExpensesProvider>
  )
}
