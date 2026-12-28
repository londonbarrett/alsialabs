import type { Locator, Page } from "@playwright/test"
import { expect } from "../fixtures"

/**
 * The link that opens a task's detail route in the mobile list row body.
 * The desktop table's title is plain text and its row click navigates, so
 * no link exists there.
 *
 * The exact match matters: the action menu of the same row is labelled
 * "Acciones para <task name>", and a substring match would make the row
 * ambiguous. The name is matched on its own span because the list link's
 * accessible name also carries the summary and the badges.
 */
function taskLink(page: Page, name: string): Locator {
  return page
    .getByRole("link")
    .filter({ has: page.getByText(name, { exact: true }) })
}

/**
 * The mobile list row of a task: the plain div that holds the task link
 * and its action menu. The link is the row's body, so the row is found
 * through it — there is no listitem and no selection button anymore.
 *
 * Only the list link carries the summary row; the table has no title link.
 * That keeps the row lookup on the mobile presentation: on desktop
 * the list is display-hidden and this resolves to nothing, never to the
 * table's name cell.
 */
export function taskItem(page: Page, name: string): Locator {
  return taskLink(page, name)
    .filter({ has: page.locator('[data-slot="task-summary-row"]') })
    .locator("xpath=..")
}

/** The desktop table row of a task, found through its name text. */
export function taskRow(page: Page, name: string): Locator {
  return page
    .getByRole("row")
    .filter({ has: page.getByText(name, { exact: true }) })
}

/**
 * The detail dialog of a task: the route-driven panel, a right sheet on
 * desktop and a bottom sheet on a phone. Its accessible name is the task
 * name (the sheet title).
 */
async function detailDialog(page: Page, name: string): Promise<Locator> {
  const detail = page.getByRole("dialog", { name, exact: true })
  // Opening a detail is a route navigation that may wait on a cold dev
  // compile, so give the shared helper more room than expect's default.
  await expect(detail).toBeVisible({ timeout: 15_000 })
  return detail
}

/**
 * Opens the detail of a task from the mobile list and returns the dialog
 * that holds it. The click is a real navigation to
 * `/app/proyectos/{projectId}/tasks/{taskId}`.
 */
export async function selectTask(
  page: Page,
  name: string
): Promise<Locator> {
  await taskItem(page, name).getByRole("link").click()
  return detailDialog(page, name)
}

/**
 * Opens the detail of a task from the desktop table and returns the dialog
 * that holds it. The title is plain text: clicking the row navigates to the
 * task route, and the intercepted panel opens over the still-mounted table.
 */
export async function openTaskFromTable(
  page: Page,
  name: string
): Promise<Locator> {
  await taskRow(page, name).getByText(name, { exact: true }).click()
  return detailDialog(page, name)
}

/**
 * Closes the detail with Escape. Closing is a navigation back to the
 * project root, so the URL loses the `/tasks/{taskId}` segment.
 */
export async function closeTaskDetail(
  page: Page,
  detail: Locator
): Promise<void> {
  // Escape is sometimes swallowed while a toast is settling; the sheet's
  // explicit Close button is the reliable path.
  await detail.getByRole("button", { name: "Close" }).click()
  // Closing is a navigation: the sheet stays mounted and hides once
  // `usePathname()` leaves the task route, which can wait on an on-demand dev
  // compile. If `router.push` stalls, browser Back performs the same
  // navigation without depending on the app's router.
  try {
    await expect(page).not.toHaveURL(/\/tasks\//, { timeout: 12_000 })
  } catch {
    await page.goBack()
    await expect(page).not.toHaveURL(/\/tasks\//, { timeout: 30_000 })
  }
  await expect(detail).toBeHidden({ timeout: 10_000 })
}

/**
 * One occurrence of a task inside the detail, found through the email of
 * its assignee.
 */
export function assignmentItem(detail: Locator, email: string): Locator {
  return detail.getByRole("listitem").filter({ hasText: email })
}

/**
 * The occurrence line of an assignment row: its own due date, date-only
 * for all-day work. The date shares a row with the closed cost, so find it
 * by its label rather than by DOM position.
 */
export function assignmentOccurrence(assignment: Locator): Locator {
  return assignment.getByLabel("Fecha de vencimiento")
}