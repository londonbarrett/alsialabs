import { getTaskAssignmentHistory } from "@/actions/tasks"
import {
  DETAIL_PAGE_SIZE,
  type TaskAssignmentHistoryDTO,
} from "@/actions/tasks/schemas"

/**
 * The spending panel's first page, loaded on the server like the task
 * detail's — but without open assignments, which the expenses tab never
 * shows. The index layout deliberately does not call this for every task.
 */
export async function loadExpenseAssignmentPage(
  projectId: string,
  taskId: string
): Promise<TaskAssignmentHistoryDTO> {
  const result = await getTaskAssignmentHistory({
    projectId,
    taskId,
    limit: DETAIL_PAGE_SIZE,
    offset: 0,
    includeOpen: false,
  })
  return result.data ?? { assignments: [], hasMore: false }
}
