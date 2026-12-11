import { test, expect } from "./fixtures"
import { assignmentItem, openTaskFromTable } from "./helpers/task-list"

const PROJECT_ID = "10000000-0000-4000-8000-000000000001"
const PROJECT_URL = `/app/proyectos/${PROJECT_ID}`
const GASTOS_URL = `${PROJECT_URL}/gastos`

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

// The specs below create tasks due today, so assert the rendered short month
// relative to today instead of pinning a month that goes stale on the 1st.
const TODAY_SHORT_MONTH = new Intl.DateTimeFormat("es-ES", {
  month: "short",
}).format(new Date())

test("a task's spending panel keeps the expenses table aligned", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(120_000)
  const taskName = `E2E layout ${Date.now()}`

  await signInAs("user1")
  await page.goto(PROJECT_URL)
  await page.getByRole("button", { name: "Agregar Tarea" }).click()
  const dialog = page.getByRole("dialog", { name: "Agregar Tarea" })
  await dialog.getByLabel("Costo base por asignación").fill("100")
  await dialog.getByLabel("Nombre de la tarea").fill(taskName)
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
  await expect(page.getByText("Tarea creada")).toBeVisible({
    timeout: 20_000,
  })
  await page.reload()

  // Close the assignment through the task's route-driven panel so the
  // expenses table has a closed row to align.
  const detail = await openTaskFromTable(page, taskName)
  const assignment = assignmentItem(detail, "user1@test.local")
  await assignment.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await assignment.getByRole("button", { name: "Guardar" }).click()
  await expect(page.getByText("Estado actualizado")).toBeVisible({
    timeout: 20_000,
  })

  await page.goto(GASTOS_URL)
  const expenseRow = page.getByRole("row", {
    name: new RegExp(taskName),
  })
  await expect(expenseRow).toBeVisible()
  // No expand caret or ActionMenu: one button opens the spending panel.
  await expect(
    expenseRow.getByRole("button", { name: "Asignaciones" })
  ).toBeVisible()
  await expect(expenseRow.getByRole("button")).toHaveCount(1)

  // Actions column is centered, including its header.
  const headersAlign = await page.evaluate(() =>
    Array.from(document.querySelectorAll("thead th")).map(
      (cell) => getComputedStyle(cell).textAlign
    )
  )
  expect(headersAlign.at(-1)).toBe("center")
  expect(
    headersAlign.slice(1).every((value) => value === "center")
  ).toBe(true)

  const taskCellAlign = await expenseRow
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.slice(1).map((cell) => getComputedStyle(cell).textAlign)
    )
  expect(taskCellAlign.every((value) => value === "center")).toBe(true)

  // Task dates use the tasks tab's locale-aware, date-only format.
  await expect(expenseRow.getByRole("cell").nth(3)).toContainText(
    TODAY_SHORT_MONTH
  )
  await expect(expenseRow.getByRole("cell").nth(3)).not.toContainText(
    "2026-"
  )
  await expect(expenseRow.getByRole("cell").nth(0)).toContainText(
    "1 cerrada"
  )

  const sortDates = await page
    .locator("table tbody tr[data-sort-date]")
    .evaluateAll((rows) =>
      rows.map((row) => row.getAttribute("data-sort-date") ?? "")
    )
  expect(sortDates).toEqual([...sortDates].sort().reverse())

  const widthsBefore = await expenseRow
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.map((cell) =>
        Math.round(cell.getBoundingClientRect().width)
      )
    )

  // Clicking anywhere on the task row opens its spending panel.
  await expenseRow.getByText(taskName).click()
  const panel = page.getByRole("dialog", {
    name: taskName,
    exact: true,
  })
  await expect(panel).toBeVisible({ timeout: 15_000 })
  await expect(page).toHaveURL(/\/gastos\/[^/]+$/)

  // The sheet is an overlay: opening it must not resize any column. Measure
  // the index row by DOM, since the modal hides it from the a11y tree.
  const widthsAfter = await page
    .locator("tr[data-sort-date]")
    .filter({ hasText: taskName })
    .locator("td")
    .evaluateAll((cells) =>
      cells.map((cell) =>
        Math.round(cell.getBoundingClientRect().width)
      )
    )
  expect(widthsAfter).toEqual(widthsBefore)

  // The panel reuses the task tab's item list: one <li> per closed
  // occurrence, with the assignee, status badge, cost and date in the item.
  const items = panel.getByRole("listitem")
  await expect(items).toHaveCount(1)
  const item = items.first()
  await expect(item).toContainText("user1@test.local")
  await expect(item).toContainText("Completado")
  await expect(item).toContainText("$100")
  await expect(item).toContainText(TODAY_SHORT_MONTH)
  await expect(item).not.toContainText(":")

  // Editing opens the same labelled cost/comment form as the task tab.
  await item.getByRole("button", { name: "Editar" }).click()
  await expect(
    item.getByRole("textbox", { name: "Costo" })
  ).toBeVisible()
  await expect(
    item.getByRole("textbox", { name: "Comentarios" })
  ).toHaveAttribute("placeholder", "Comentarios")

  await page.screenshot({ path: "/tmp/expense-task-panel.png" })
})
