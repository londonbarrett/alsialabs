import { getTaskAssignmentHistory } from "@/actions/tasks"
import {
  DETAIL_PAGE_SIZE,
  type TaskAssignmentHistoryDTO,
} from "@/actions/tasks/schemas"

/**
 * The detail route's first assignment page, loaded on the server so the
 * panel never needs a client fetch for its initial rows. The index layout
 * deliberately does not call this: it would fetch 20 rows for every task.
 */
export async function loadTaskAssignmentPage(
  projectId: string,
  taskId: string
): Promise<TaskAssignmentHistoryDTO> {
  const result = await getTaskAssignmentHistory({
    projectId,
    taskId,
    limit: DETAIL_PAGE_SIZE,
    offset: 0,
    includeOpen: true,
  })
  return result.data ?? { assignments: [], hasMore: false }
}
