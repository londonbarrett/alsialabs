import type { Locator, Page } from "@playwright/test"
import { test, expect } from "./fixtures"
import {
  assignmentItem,
  closeTaskDetail,
  openTaskFromTable,
} from "./helpers/task-list"

const PROJECT_ID = "10000000-0000-4000-8000-000000000001"
const PROJECT_URL = `/app/proyectos/${PROJECT_ID}`
const GASTOS_URL = `${PROJECT_URL}/gastos`

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
}

function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}`
}

/**
 * Creates a one-off task with a single assignee (user1) through the wizard.
 * A missing `cost` leaves the base-cost field empty, the zero-cost case. The
 * caller must already be on the project's tasks tab; this reloads it so the
 * optimistic temp id is swapped for the server one.
 */
async function createOneOffTask(
  page: Page,
  name: string,
  cost?: string
): Promise<void> {
  await page.getByRole("button", { name: "Agregar Tarea" }).click()
  const dialog = page.getByRole("dialog", { name: "Agregar Tarea" })
  if (cost !== undefined) {
    await dialog.getByLabel("Costo base por asignación").fill(cost)
  }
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
  await expect(page.getByText("Tarea creada")).toBeVisible({
    timeout: 20_000,
  })
  await page.reload()
}

/** Creates a daily repeating task with an active schedule and one assignee. */
async function createRepeatingTask(
  page: Page,
  name: string
): Promise<void> {
  await page.getByRole("button", { name: "Agregar Tarea" }).click()
  const dialog = page.getByRole("dialog", { name: "Agregar Tarea" })
  await dialog.getByLabel("Nombre de la tarea").fill(name)
  await dialog.getByRole("button", { name: "Agregar asignado" }).click()
  await page
    .getByRole("menuitemcheckbox", { name: /user1@test\.local/ })
    .click()
  await dialog.getByRole("button", { name: "Continuar" }).click()
  await dialog
    .getByRole("switch", { name: "Repetir esta tarea" })
    .click()
  await dialog.getByRole("switch", { name: "Todo el día" }).click()
  await dialog
    .getByLabel("Fecha de inicio")
    .fill(toDateInput(new Date()))
  await dialog
    .getByLabel("Fecha de vencimiento")
    .fill(toDateInput(daysFromNow(30)))
  await dialog.getByLabel("Realizar a las").fill("09:00")
  await dialog.getByLabel("Hora de fin").fill("17:00")
  await dialog.getByLabel("Frecuencia").click()
  await page.getByRole("option", { name: "Diaria" }).click()
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Tarea creada")).toBeVisible({
    timeout: 20_000,
  })
  await page.reload()
}

/** Closes the single open occurrence in the detail panel, spawning the next one. */
async function closeOpenOccurrence(
  page: Page,
  detail: Locator
): Promise<void> {
  const open = assignmentItem(detail, "user1@test.local").filter({
    has: page.getByRole("combobox"),
  })
  await open.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await open.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await open.getByRole("button", { name: "Guardar" }).click()
  await expect(page.getByText("Estado actualizado")).toBeVisible({
    timeout: 20_000,
  })
}

/** Assignee occurrences of a repeating task inside the detail panel. */
function repeatingPersonRows(detail: Locator): Locator {
  return assignmentItem(detail, "user1@test.local")
}

/** The one open occurrence: the only person row with a status combobox. */
function openOccurrence(page: Page, person: Locator): Locator {
  return person.filter({ has: page.getByRole("combobox") })
}

test("task rows in expenses are read-only and count only closed assignments", async ({
  page,
  signInAs,
}) => {
  // Create + close + recost + two navigations + reload; the shared dev server
  // compiles routes on demand.
  test.setTimeout(120_000)
  const taskName = uniqueName("E2E expense task")

  await signInAs("user1")
  await page.goto(PROJECT_URL)
  await createOneOffTask(page, taskName, "100")

  // Close the single assignment through the task's route-driven panel so
  // its cost counts.
  const detail = await openTaskFromTable(page, taskName)
  await closeOpenOccurrence(page, detail)

  await page.goto(GASTOS_URL)

  // The task row is present, read-only, and reports the closed-only total.
  const expenseRow = page.getByRole("row", {
    name: new RegExp(taskName),
  })
  await expect(expenseRow).toBeVisible()
  await expect(expenseRow.getByRole("cell").nth(2)).toHaveText("$100")
  // No ActionMenu and no expand toggle: one button opens the panel.
  await expect(
    expenseRow.getByRole("button", { name: "Asignaciones" })
  ).toBeVisible()
  await expect(expenseRow.getByRole("button")).toHaveCount(1)

  // The panel shows one closed assignment through the task tab's item list:
  // a status badge and cost text, with no status combobox and no Reopen.
  await expenseRow.getByText(taskName).click()
  const panel = page.getByRole("dialog", {
    name: taskName,
    exact: true,
  })
  await expect(panel).toBeVisible({ timeout: 15_000 })
  const item = panel.getByRole("listitem").first()
  await expect(item).toContainText("Completado")
  await expect(item.getByRole("combobox")).toHaveCount(0)

  // Recosting uses the same labelled Edit form as the task tab.
  await item.getByRole("button", { name: "Editar" }).click()
  const costInput = item.getByRole("textbox", { name: "Costo" })
  await expect(costInput).toBeVisible()
  await costInput.fill("150")
  await expect(costInput).toHaveValue("$150")
  await item.getByRole("button", { name: "Guardar" }).click()
  await expect(item).toContainText("$150")
  // The open panel reads the task from the store, so its own header follows
  // the saved total too — not just the index row underneath the sheet.
  await expect(
    panel.locator('[data-slot="expense-panel-total"]')
  ).toHaveText("$150", { timeout: 20_000 })
  // The modal sheet hides the index from the accessibility tree; close it
  // before reading the row and the header total.
  await page.keyboard.press("Escape")
  await expect(panel).toBeHidden()
  await expect(page).toHaveURL(GASTOS_URL)
  await expect(expenseRow.getByRole("cell").nth(2)).toHaveText("$150", {
    timeout: 20_000,
  })
  // The card header total sums every row (expenses, paid invoices, and task
  // closed totals). Other specs share this project, so assert the invariant at
  // one snapshot: our $150 task is in the row sum and the header equals it.
  const amountTexts = await page
    .getByRole("row")
    .filter({ has: page.getByRole("cell") })
    .locator("xpath=./td[3]")
    .allTextContents()
  const rowSum = amountTexts
    .filter((text) => text.includes("$"))
    .reduce(
      (sum, text) => sum + (Number(text.replace(/[$,]/g, "")) || 0),
      0
    )
  expect(rowSum).toBeGreaterThanOrEqual(150)
  const headerTotalText =
    (await page
      .locator('[data-slot="expense-header-total"]')
      .textContent()) ?? ""
  const headerTotal = Number(
    (headerTotalText.match(/\$([\d,.]+)/)?.[1] ?? "0").replace(/,/g, "")
  )
  expect(headerTotal).toBe(rowSum)

  // The combined save settles with the assignment-details toast.
  await expect(page.getByText("Comentario actualizado")).toBeVisible({
    timeout: 20_000,
  })
  await page.reload()
  const reloadedRow = page.getByRole("row", {
    name: new RegExp(taskName),
  })
  await expect(reloadedRow).toBeVisible()
  await expect(reloadedRow.getByRole("cell").nth(2)).toHaveText("$150")
})

test("zero-cost tasks still appear in expenses", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(120_000)
  const taskName = uniqueName("E2E expense zero")

  await signInAs("user1")
  await page.goto(PROJECT_URL)
  await createOneOffTask(page, taskName)

  // Close the zero-cost assignment so the task has a closed row to report.
  const detail = await openTaskFromTable(page, taskName)
  await closeOpenOccurrence(page, detail)

  await page.goto(GASTOS_URL)
  const expenseRow = page.getByRole("row", {
    name: new RegExp(taskName),
  })
  await expect(expenseRow).toBeVisible()
  await expect(expenseRow.getByRole("cell").nth(2)).toHaveText("$0")
})

test("tasks without closed assignments are not shown in expenses", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(120_000)
  const taskName = uniqueName("E2E expense open only")

  await signInAs("user1")
  await page.goto(PROJECT_URL)
  await createOneOffTask(page, taskName)

  await page.goto(GASTOS_URL)
  await expect(
    page.getByRole("row", { name: new RegExp(taskName) })
  ).toHaveCount(0)
})

test("a repeating task's closed history is paginated in expenses", async ({
  page,
  signInAs,
}) => {
  // 22 closes (each a status write + successor spawn), a second page fetch,
  // and a recost: the shared dev server compiles routes on demand, so give
  // the whole flow room under full-suite load.
  test.setTimeout(240_000)
  const taskName = uniqueName("E2E expense repeat")

  await signInAs("user1")
  await page.goto(PROJECT_URL)
  await createRepeatingTask(page, taskName)

  const taskRow = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(taskRow).toBeVisible()
  // The task title and the recurring badge share one line; the badge is
  // fixed-size. The table is an index now — no caret.
  await expect(taskRow.getByLabel("Recurrente")).toBeVisible()
  const badgeBox = await taskRow.getByLabel("Recurrente").boundingBox()
  const titleBox = await taskRow
    .getByText(taskName, { exact: true })
    .boundingBox()
  const centers = [badgeBox, titleBox].map(
    (box) => (box?.y ?? 0) + (box?.height ?? 0) / 2
  )
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(14)

  // Close 22 occurrences through the task's route-driven panel. Every close
  // spawns the next day's successor. The detail list is capped at 20 rows, so
  // pin the single open row rather than a growing count past the first page.
  // 22 closes give the spending panel two pages of closed history.
  const detail = await openTaskFromTable(page, taskName)
  const person = repeatingPersonRows(detail)
  await expect(person).toHaveCount(1)
  for (let i = 0; i < 22; i++) {
    const open = openOccurrence(page, person).first()
    await open.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await open.getByRole("combobox").click()
    await page.getByRole("option", { name: "Completado" }).click()
    await open.getByRole("button", { name: "Guardar" }).click()
    await expect(openOccurrence(page, person)).toHaveCount(1, {
      timeout: 20_000,
    })
  }
  // Task-level terminal total (a server-side count) confirms 22 closes.
  // Close the panel to read the index: the modal sheet takes the table out
  // of the accessibility tree.
  await closeTaskDetail(page, detail)
  await expect(taskRow).toContainText("22 cerradas")

  await page.goto(GASTOS_URL)

  // Like the task tab, the route loads the first 20 closed occurrences on the
  // server; Load more fetches the remaining two.
  const expenseRow = page.getByRole("row", {
    name: new RegExp(taskName),
  })
  await expect(expenseRow).toBeVisible()
  await expect(
    expenseRow.getByRole("cell").nth(3).getByLabel("Recurrente")
  ).toBeVisible()
  const rowText = (await expenseRow.textContent()) ?? ""
  expect(rowText).toContain("cerradas")
  const amountCell = expenseRow.getByRole("cell").nth(2)
  await expect(amountCell).toHaveText("$0")

  await expenseRow.getByText(taskName).click()
  const panel = page.getByRole("dialog", {
    name: taskName,
    exact: true,
  })
  await expect(panel).toBeVisible({ timeout: 15_000 })
  const items = panel.getByRole("listitem")
  const loadMore = panel.getByRole("button", { name: "Cargar más" })
  await expect(items).toHaveCount(20)
  await expect(loadMore).toBeVisible()
  // A close still settling would change membership and discard the page.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)

  // Hold the fetch so the spinner inside Load more is observable.
  let delayFirstPost = true
  await page.route("**/gastos**", async (route) => {
    if (delayFirstPost && route.request().method() === "POST") {
      delayFirstPost = false
      await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    await route.continue()
  })
  await loadMore.click()
  await expect(loadMore.getByRole("status")).toBeVisible({
    timeout: 5_000,
  })
  await expect(page.getByText("Cargando...")).toHaveCount(0)
  await expect(items).toHaveCount(22, { timeout: 20_000 })
  await expect(loadMore).toHaveCount(0)

  // The oldest item can only have come from a Cargar más fetch — the slim
  // store set is at most the newest-per-assignee row, never this one. Its
  // shared Edit form must save the recost and keep the new values visible
  // even though the fetched row is not in the store.
  const delta = 40
  const fetchedItem = items.last()
  await fetchedItem.getByRole("button", { name: "Editar" }).click()
  const fetchedCost = fetchedItem.getByRole("textbox", {
    name: "Costo",
  })
  const fetchedNote = fetchedItem.getByRole("textbox", {
    name: "Comentarios",
  })
  await expect(fetchedCost).toBeVisible()
  await fetchedCost.fill(String(delta))
  await fetchedNote.fill("Recost de historial")
  await expect(fetchedCost).toHaveValue(`$${delta}`)
  await fetchedItem.getByRole("button", { name: "Guardar" }).click()
  await expect(fetchedItem).toContainText(`$${delta}`)
  await expect(fetchedItem).toContainText("Recost de historial")
  // Close the sheet before reading the index again. Pinned at "$0" above,
  // so the total must now read the +40 delta.
  await page.keyboard.press("Escape")
  await expect(panel).toBeHidden()
  await expect(amountCell).toHaveText(`$${delta}`, { timeout: 20_000 })
  await expect(page.getByText("Comentario actualizado")).toBeVisible({
    timeout: 20_000,
  })
})
