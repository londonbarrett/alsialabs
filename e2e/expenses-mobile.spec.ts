import { test, expect } from "./fixtures"
import { assignmentItem, closeTaskDetail } from "./helpers/task-list"

const PROJECT_ID = "10000000-0000-4000-8000-000000000001"
const PROJECT_URL = `/app/proyectos/${PROJECT_ID}`
const GASTOS_URL = `${PROJECT_URL}/gastos`

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

/** A closed one-off task is the only seeded-independent way to get a task row
 * in expenses: the tab lists tasks with closed assignments only. */
async function createClosedTask(
  page: import("@playwright/test").Page,
  name: string
) {
  await page.goto(PROJECT_URL)
  // At 360px the page has both the add label and the FAB; the FAB is unique.
  await page.locator('button.fixed[aria-label="Agregar Tarea"]').click()
  const dialog = page.getByRole("dialog", { name: "Agregar Tarea" })
  await dialog.getByLabel("Nombre de la tarea").fill(name)
  await dialog.getByRole("button", { name: "Agregar asignado" }).click()
  await page
    .getByRole("menuitemcheckbox", { name: /user1@test\.local/ })
    .click()
  await dialog.getByRole("button", { name: "Continuar" }).click()
  await dialog
    .getByLabel("Fecha de vencimiento")
    .fill(toDateInput(new Date()))
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  // The optimistic row carries a temp id until the create action commits;
  // reload so the list link points at the server task.
  await page.reload()

  // The phone index is a list; open the task from its item with a generous
  // timeout because the shared dev server compiles routes on demand.
  const taskLink = page.getByRole("link", { name: new RegExp(name) })
  await expect(taskLink).toBeVisible({ timeout: 15_000 })
  await taskLink.click()
  await expect(page).toHaveURL(/\/tasks\/[^/]+$/, { timeout: 30_000 })
  const detail = page.getByRole("dialog", { name, exact: true })
  await expect(detail).toBeVisible({ timeout: 30_000 })
  const assignment = assignmentItem(detail, "user1@test.local")
  await assignment.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await assignment.getByRole("button", { name: "Guardar" }).click()
  await closeTaskDetail(page, detail)
}

test("the mobile expenses tab is an item list that opens the spending panel", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(120_000)
  await signInAs("user1")
  await page.setViewportSize({ width: 360, height: 800 })
  const taskName = `E2E mobile expense ${Date.now()}`
  await createClosedTask(page, taskName)

  await page.goto(GASTOS_URL)

  // The table is desktop-only: on a phone the same rows are items.
  await expect(page.locator("table").first()).toBeHidden()
  const item = page.getByRole("link", { name: new RegExp(taskName) })
  await expect(item).toBeVisible()

  // The overall total lives in the card header, not in a footer.
  await expect(
    page.locator('[data-slot="expense-header-total"]')
  ).toBeVisible()

  // Same add controls as the task card: a label by the list and a FAB.
  const fab = page.locator('button.fixed[aria-label="Agregar Gasto"]')
  await expect(fab).toBeVisible()
  await expect(
    page.locator('[data-slot="add-expense-label"]')
  ).toBeVisible()
  await fab.click()
  const addDialog = page.getByRole("dialog", { name: "Agregar Gasto" })
  await expect(addDialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(addDialog).toBeHidden()

  const dims = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }))
  expect(dims.docScrollWidth).toBeLessThanOrEqual(dims.innerWidth)

  // Tapping the item opens the same route-driven panel, as a bottom sheet.
  await item.click()
  const panel = page.getByRole("dialog", {
    name: taskName,
    exact: true,
  })
  await expect(panel).toBeVisible({ timeout: 15_000 })
  await expect(panel).toHaveAttribute("data-side", "bottom")
  await expect(page).toHaveURL(/\/gastos\/[^/]+$/)

  await page.keyboard.press("Escape")
  await expect(panel).toBeHidden()
  await expect(page).toHaveURL(GASTOS_URL)
})
