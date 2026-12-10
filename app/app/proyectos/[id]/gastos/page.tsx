import { getExpenseCategories } from "@/actions/expenses"
import { ProjectExpenses } from "@/components/projects/expenses/project-expenses"
import { unwrapResponse } from "@/lib/util/unwrap"

export default async function ProjectExpensesPage() {
  return (
    <ProjectExpenses
      categories={unwrapResponse(await getExpenseCategories())}
    />
  )
}
