import type { Locator, Page, Request } from "@playwright/test"
import { test, expect } from "./fixtures"
import {
  assignmentItem,
  assignmentOccurrence,
  closeTaskDetail,
  openTaskFromTable,
} from "./helpers/task-list"

const PROJECT_ID = "10000000-0000-4000-8000-000000000001"
const PROJECT_URL = `/app/proyectos/${PROJECT_ID}`
const EMPTY_PROJECT_URL = `/app/proyectos/10000000-0000-4000-8000-000000000006`
/** Any task detail route of the roles project, whatever the task id. */
const TASK_ROUTE = new RegExp(`${PROJECT_URL}/tasks/[^/]+$`)

// E2E Collaborator (user2): the one seeded member every scenario shares.
// Never user3 — multi-assignee.spec deletes that membership mid-run.
const ASSIGNEE_EMAIL = "user2@test.local"

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
}

async function openCreateDialog(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: "Agregar Tarea" }).click()
  const dialog = page.getByRole("dialog", { name: "Agregar Tarea" })
  await expect(dialog).toBeVisible()
  return dialog
}

const COLLABORATOR = /E2E Collaborator/
const OWNER = /user1@test\.local/

async function fillDetails(
  page: Page,
  dialog: Locator,
  name: string,
  assignees: RegExp[]
): Promise<void> {
  await dialog.getByLabel("Nombre de la tarea").fill(name)
  for (const assignee of assignees) {
    await dialog
      .getByRole("button", { name: "Agregar asignado" })
      .click()
    await page
      .getByRole("menuitemcheckbox", { name: assignee })
      .click()
  }
  await dialog.getByRole("button", { name: "Continuar" }).click()
}

async function createOneOffTask(
  page: Page,
  {
    name,
    assignee = false,
    day,
  }: { name: string; assignee?: boolean; day: Date }
): Promise<void> {
  const dialog = await openCreateDialog(page)
  await fillDetails(page, dialog, name, assignee ? [COLLABORATOR] : [])
  await dialog.getByLabel("Fecha de vencimiento").fill(toDateInput(day))
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  // The commit swaps the optimistic temp id for the real one; opening the
  // task route before it lands would name a row the server never knew.
  await expect(page.getByText("Tarea creada").first()).toBeVisible()
}

async function createDailyRepeatingTask(
  page: Page,
  {
    name,
    assignee = false,
    assignees = assignee ? [COLLABORATOR] : [],
    startDate,
    endDate,
    startTime = "09:00",
    endTime = "17:00",
  }: {
    name: string
    assignee?: boolean
    assignees?: RegExp[]
    startDate: Date
    endDate: Date
    startTime?: string
    endTime?: string
  }
): Promise<void> {
  const dialog = await openCreateDialog(page)
  await fillDetails(page, dialog, name, assignees)
  await dialog
    .getByRole("switch", { name: "Repetir esta tarea" })
    .click()
  // All-day is the default and hides the occurrence time — switch it off.
  await dialog.getByRole("switch", { name: "Todo el día" }).click()
  await expect(dialog.getByLabel("Realizar a las")).toBeVisible()
  await dialog
    .getByLabel("Fecha de inicio")
    .fill(toDateInput(startDate))
  await dialog
    .getByLabel("Fecha de vencimiento")
    .fill(toDateInput(endDate))
  await dialog.getByLabel("Realizar a las").fill(startTime)
  await dialog.getByLabel("Hora de fin").fill(endTime)
  await dialog.getByLabel("Frecuencia").click()
  await page.getByRole("option", { name: "Diaria" }).click()
  await expect(dialog.getByLabel("Frecuencia")).toContainText("Diaria")
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Tarea creada").first()).toBeVisible()
}

async function openEdit(page: Page, row: Locator): Promise<Locator> {
  await row.getByRole("button", { name: "Editar", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Editar Tarea" })
  await expect(dialog).toBeVisible()
  return dialog
}

async function saveEdit(page: Page, dialog: Locator): Promise<void> {
  await dialog.getByRole("button", { name: "Continuar" }).click()
  await dialog.getByRole("button", { name: "Guardar cambios" }).click()
  await expect(dialog).toBeHidden()
  await expect(
    page.getByText("Tarea actualizada").first()
  ).toBeVisible()
}

async function removeAssigneeAsCancelled(
  page: Page,
  dialog: Locator
): Promise<void> {
  await dialog
    .getByRole("button", { name: "Eliminar E2E Collaborator" })
    .click()
  const confirm = page.getByRole("dialog", {
    name: "¿Quitar asignado?",
  })
  await expect(confirm).toBeVisible()
  await confirm
    .getByRole("button", { name: "Marcar como cancelado" })
    .click()
  await expect(confirm).toBeHidden()
  await expect(
    dialog.getByRole("button", { name: "Eliminar E2E Collaborator" })
  ).toHaveCount(0)
}

/**
 * The assignee's occurrences inside the route-driven detail panel: list
 * items carrying the email, which the index row never renders (avatars
 * only). The table has no inline assignment rows anymore — the panel owns
 * them all.
 */
function personRows(detail: Locator, email = ASSIGNEE_EMAIL): Locator {
  return assignmentItem(detail, email)
}

/**
 * The occurrence line renders the row's due date with time in the pinned
 * es-ES locale ("20 nov, 17:00"). Returns its day as a timestamp so a
 * region of lines can be checked newest-first. Year is inferred from the
 * current date so ordering stays correct across a December→January run.
 */
const ES_MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
]

function occurrenceStart(text: string): number {
  const match = text.match(/(\d{1,2})\s+([a-z]+)/i)
  if (!match) throw new Error(`unparseable occurrence line: ${text}`)
  const day = Number(match[1])
  const month = ES_MONTHS.findIndex((name) =>
    (match![2] ?? "").toLowerCase().startsWith(name)
  )
  if (month < 0) throw new Error(`unparseable occurrence month: ${text}`)
  const now = new Date()
  let year = now.getFullYear()
  if (month > now.getMonth() + 6) year -= 1
  if (month < now.getMonth() - 6) year += 1
  return new Date(year, month, day).getTime()
}

/**
 * The history section's fetches are the only POSTs on this page whose
 * arguments carry limit/offset — the key for intercepting or counting
 * them (the action id on the wire is an opaque hash, not the name).
 */
function isHistoryCall(request: Request): boolean {
  const body = request.postData() ?? ""
  return (
    request.method() === "POST" &&
    body.includes('"limit"') &&
    body.includes('"offset"')
  )
}

/**
 * Bring a row to the middle of the viewport before driving its status
 * select. `block: "start"` parks it under the sticky header, whose
 * overlay fails the hit-target check and makes Playwright re-scroll
 * the row into sonner's bottom-right toast corner — where the option
 * then can't be clicked. Center clears both hazards.
 */
async function pinRow(row: Locator): Promise<void> {
  await row.evaluate((el) => el.scrollIntoView({ block: "center" }))
}

const openFilter = (page: Page): Locator =>
  page.getByRole("button", { name: "Abiertas", exact: true })
const archivedFilter = (page: Page): Locator =>
  page.getByRole("button", { name: "Archivadas", exact: true })

/**
 * Clicks a visibility filter the open detail sheet covers. The sheet is
 * modal: the index behind it leaves the accessibility tree, so the click
 * is dispatched on the DOM node instead — React's handler still runs.
 */
async function clickFilterBehindSheet(
  page: Page,
  label: string
): Promise<void> {
  const clicked = await page.evaluate((text) => {
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    )
    if (!(button instanceof HTMLElement)) return false
    button.click()
    return true
  }, label)
  expect(clicked, `no filter "${label}" behind the sheet`).toBe(true)
}

/**
 * A task's index row read while the detail sheet is open. Role locators
 * cannot see the inert index, so this is a CSS lookup filtered to the
 * rows actually on screen (the hidden Activity view keeps its rows in the
 * DOM, display-none).
 */
function visibleRow(page: Page, name: string): Locator {
  return page
    .locator("tr")
    .filter({ hasText: name })
    .filter({ visible: true })
}

async function clickRowAction(row: Locator, name: string): Promise<void> {
  await row.getByRole("button", { name, exact: true }).click()
}

async function archiveTask(
  page: Page,
  row: Locator,
  closeAs: "finalizada" | "cancelada"
): Promise<void> {
  await clickRowAction(row, "Archivar")
  const dialog = page.getByRole("dialog", { name: "¿Archivar tarea?" })
  await expect(dialog).toBeVisible()
  await dialog
    .getByRole("button", { name: `Marcar como ${closeAs}` })
    .click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Tarea archivada").first()).toBeVisible()
}

async function unarchiveTask(page: Page, row: Locator): Promise<void> {
  await clickRowAction(row, "Desarchivar")
  await expect(page.getByText("Tarea restaurada").first()).toBeVisible()
}

/** Step 2 of the edit wizard: move the due date, then save. */
async function changeDueDate(
  page: Page,
  dialog: Locator,
  day: Date
): Promise<void> {
  await dialog.getByRole("button", { name: "Continuar" }).click()
  await dialog.getByLabel("Fecha de vencimiento").fill(toDateInput(day))
  await dialog.getByRole("button", { name: "Guardar cambios" }).click()
  await expect(dialog).toBeHidden()
  await expect(
    page.getByText("Tarea actualizada").first()
  ).toBeVisible()
}

test("a completed one-off task stays under Open with a Reopen control", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter reopen ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createOneOffTask(page, {
    name: taskName,
    assignee: true,
    day: new Date(),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(openFilter(page)).toHaveAttribute("aria-pressed", "true")

  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  await person.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await expect(
    page.getByText("Estado actualizado").first()
  ).toBeVisible()

  // Status no longer drives list membership: Done keeps the task in Open.
  // The index is inert behind the modal panel, so read its row with CSS.
  await expect(visibleRow(page, taskName)).toContainText("1 cerrada")

  // Read-only badge and a Reopen control — never a status select.
  await expect(person).toHaveCount(1)
  await expect(person).toContainText("Completado")
  await expect(person.getByRole("combobox")).toHaveCount(0)
  const reopen = person.getByRole("button", { name: "Reabrir" })
  await expect(reopen).toBeVisible()

  await reopen.click()
  await expect(
    page.getByText("Estado actualizado").first()
  ).toBeVisible()
  await expect(person.getByRole("combobox")).toHaveCount(1)
  await expect(reopen).toHaveCount(0)
  await expect(visibleRow(page, taskName)).toContainText("1 abierta")

  // The task never moved: nothing is under Archived.
  await closeTaskDetail(page, detail)
  await expect(openFilter(page)).toHaveAttribute("aria-pressed", "true")
  await archivedFilter(page).click()
  await expect(archivedFilter(page)).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(row).toHaveCount(0)
})

test("a repeating task emptied through the wizard stays under Open without reopen", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter repeating ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  // A schedule that already ended: once its only assignment is cancelled the
  // task has zero open rows past its due date — and still lives under Open.
  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: daysFromNow(-5),
    endDate: daysFromNow(-3),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row.getByLabel("Recurrente")).toBeVisible()

  const dialog = await openEdit(page, row)
  await removeAssigneeAsCancelled(page, dialog)
  await saveEdit(page, dialog)

  await expect(row).toBeVisible()
  await expect(openFilter(page)).toHaveAttribute("aria-pressed", "true")

  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  // Zero-open: the history section renders the store's closed row from
  // first paint (its zero-open scope) — the selector is block-agnostic,
  // so the row-count claims hold.
  await expect(person).toHaveCount(1)
  await expect(person).toContainText("Cancelado")
  await expect(person.getByRole("combobox")).toHaveCount(0)
  // Recurrence forbids reopen-by-flip: badges only.
  await expect(
    person.getByRole("button", { name: "Reabrir" })
  ).toHaveCount(0)

  // A zero-open repeating task gets Load More; its single closed row is
  // already on screen, so the click fetches nothing new (deduped
  // against the zero-open scope) and the button goes away without
  // duplicating the row.
  const loadMore = detail.getByRole("button", { name: "Cargar más" })
  await expect(loadMore).toBeVisible()
  await loadMore.click()
  await expect(loadMore).toHaveCount(0)
  await expect(person).toHaveCount(1)
  await closeTaskDetail(page, detail)

  // The wizard is still the way back: Edit stays as an inline icon.
  await expect(
    row.getByRole("button", { name: "Editar", exact: true })
  ).toBeVisible()
})

test("archiving a repeating task spawns nothing, stays editable, and unarchiving reopens it", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter archive ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  // Occurrence at 23:58 today: archive preserves the dates and times, so the
  // unarchive check finds the in-range occurrence later the same day.
  const originalEndDate = daysFromNow(30)
  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: new Date(),
    endDate: originalEndDate,
    startTime: "23:58",
    endTime: "23:59",
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 abierta")

  // A comment written while the task is live must stay readable once it
  // is archived.
  const note = `E2E archived note ${Date.now()}`
  await row.getByRole("button", { name: "Comentarios" }).click()
  const liveSheet = page.getByRole("dialog", { name: taskName })
  await liveSheet.getByPlaceholder("Agregar un comentario...").fill(note)
  await page.keyboard.press("Enter")
  await expect(liveSheet.getByText(note)).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(liveSheet).toBeHidden()

  await archiveTask(page, row, "finalizada")

  // The task leaves Open; the filter never auto-flips.
  await expect(row).toHaveCount(0)
  await expect(openFilter(page)).toHaveAttribute("aria-pressed", "true")

  await archivedFilter(page).click()
  await expect(archivedFilter(page)).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(row).toBeVisible()

  // The assignee column is roster-driven: the collaborator's avatar shows
  // on the archived row, never the Unassigned label.
  await expect(row).not.toContainText("Sin asignar")
  await expect(
    row.locator('[data-slot="avatar-fallback"]')
  ).toHaveCount(1)
  await expect(row.getByText("E2", { exact: true })).toBeVisible()

  // Archive closed the open occurrence and spawned no successor.
  await expect(row).not.toContainText("abierta")
  await expect(row).toContainText("1 cerrada")
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  await expect(person).toContainText("Completado")

  // The history rows are badge-only because repeat chains can't be
  // reopened — recurrence, not a freeze.
  await expect(person.getByRole("combobox")).toHaveCount(0)
  await expect(
    person.getByRole("button", { name: "Reabrir" })
  ).toHaveCount(0)
  await closeTaskDetail(page, detail)

  // The row itself is editable: the priority select is live on the
  // archived task; the due cell keeps the task's original date and time,
  // unchanged by archive.
  await expect(row.getByRole("combobox")).toHaveCount(1)
  const originalDueDay = new Intl.DateTimeFormat("es-ES", {
    month: "short",
    day: "numeric",
  }).format(originalEndDate)
  const dueCell = row.locator("td").nth(3)
  await expect(dueCell).toContainText(originalDueDay)
  await expect(dueCell).not.toContainText(":")

  // Comments stay fully writable on the archived task: the note is
  // readable, a new comment posts, and own comments keep edit/delete.
  await row.getByRole("button", { name: "Comentarios" }).click()
  const archivedSheet = page.getByRole("dialog", { name: taskName })
  await expect(archivedSheet.getByText(note)).toBeVisible()
  const input = archivedSheet.getByPlaceholder("Agregar un comentario...")
  await expect(input).toBeVisible()
  await input.fill("E2E archived reply")
  await page.keyboard.press("Enter")
  await expect(
    archivedSheet.getByText("E2E archived reply")
  ).toBeVisible()
  await expect(archivedSheet.locator(".lucide-pencil")).toHaveCount(2)
  await expect(archivedSheet.locator(".lucide-trash-2")).toHaveCount(2)
  await page.keyboard.press("Escape")
  await expect(archivedSheet).toBeHidden()

  // Inline icons: Edit, Unarchive and Delete; Archive is gone (already archived).
  await expect(
    row.getByRole("button", { name: "Editar", exact: true })
  ).toBeVisible()
  await expect(
    row.getByRole("button", { name: "Desarchivar", exact: true })
  ).toBeVisible()
  await expect(
    row.getByRole("button", { name: "Eliminar", exact: true })
  ).toBeVisible()
  await expect(
    row.getByRole("button", { name: "Archivar", exact: true })
  ).toHaveCount(0)

  // Unarchive: the row leaves Archived (no auto-flip) and, being
  // repeating with an in-range occurrence, reopens work immediately.
  await unarchiveTask(page, row)
  await expect(row).toHaveCount(0)
  await expect(archivedFilter(page)).toHaveAttribute(
    "aria-pressed",
    "true"
  )

  await openFilter(page).click()
  await expect(openFilter(page)).toHaveAttribute("aria-pressed", "true")
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 abierta")
  const reopened = await openTaskFromTable(page, taskName)
  await expect(personRows(reopened).getByRole("combobox")).toHaveCount(1)
  await closeTaskDetail(page, reopened)
})

test("archiving a task with no open assignments skips the disposition dialog", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter no-open archive ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  // The column header is plural: it lists the roster, not one assignee.
  await expect(
    page.getByRole("columnheader", { name: "Asignados" })
  ).toBeVisible()

  // A task without an assignee has zero assignment rows, so there is no
  // open work for the disposition dialog to close.
  const dueDay = daysFromNow(2)
  await createOneOffTask(page, {
    name: taskName,
    assignee: false,
    day: dueDay,
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()

  // An all-day task's due cell shows the date only — no assignment-row
  // date or time leaks into it.
  const dueCell = row.locator("td").nth(3)
  await expect(dueCell).toContainText(
    new Intl.DateTimeFormat("es-ES", {
      month: "short",
      day: "numeric",
    }).format(dueDay)
  )
  // Only the formatted date value itself must stay time-free.
  const dueValue = (await dueCell.textContent()) ?? ""
  expect(dueValue).not.toContain(":")

  await clickRowAction(row, "Archivar")

  // No dialog: the archive fires immediately and the row leaves Open.
  await expect(
    page.getByRole("dialog", { name: "¿Archivar tarea?" })
  ).toHaveCount(0)
  await expect(page.getByText("Tarea archivada").first()).toBeVisible()
  await expect(row).toHaveCount(0)

  await archivedFilter(page).click()
  await expect(row).toBeVisible()
})

test("a one-off task archived as cancelled returns to Open with its roster intact", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter roster ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createOneOffTask(page, {
    name: taskName,
    assignee: true,
    day: daysFromNow(2),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()

  await archiveTask(page, row, "cancelada")
  await expect(row).toHaveCount(0)

  await archivedFilter(page).click()
  await expect(row).toBeVisible()

  // The assignee column is roster-driven on an archived row too: the
  // collaborator's avatar shows, never the Unassigned label.
  await expect(row).not.toContainText("Sin asignar")
  await expect(
    row.locator('[data-slot="avatar-fallback"]')
  ).toHaveCount(1)
  await expect(row.getByText("E2", { exact: true })).toBeVisible()

  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  await expect(person).toContainText("Cancelado")

  // Frozen no more: the archived row reopens its closed occurrence and
  // the reopened row drives the status select. Re-closing as Cancelado
  // leaves the task exactly as it was — nothing spawns while archived.
  const reopen = person.getByRole("button", { name: "Reabrir" })
  await expect(reopen).toBeVisible()
  await reopen.click()
  await expect(
    page.getByText("Estado actualizado").first()
  ).toBeVisible()
  await closeTaskDetail(page, detail)
  await expect(row).toContainText("1 abierta")

  const reopened = await openTaskFromTable(page, taskName)
  const personOpen = personRows(reopened)
  await pinRow(personOpen)
  await personOpen.getByRole("combobox").click()
  await page.getByRole("option", { name: "Cancelado" }).click()
  await expect(personOpen).toHaveCount(1)
  await expect(personOpen).toContainText("Cancelado")
  await closeTaskDetail(page, reopened)
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")

  // Editing the archived task is allowed: the added assignee takes the
  // membership row but opens nothing, and the roster-driven column shows
  // both people.
  const edit = await openEdit(page, row)
  await edit.getByRole("button", { name: "Agregar asignado" }).click()
  await page
    .getByRole("menuitemcheckbox", { name: /user1@test\.local/ })
    .click()
  await expect(
    edit.getByRole("button", { name: "Eliminar user1@test.local" })
  ).toBeVisible()
  await saveEdit(page, edit)
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")
  // The added owner has no assignment row (archived tasks never open
  // one) yet the roster-driven column renders both people.
  await expect(
    row.locator('[data-slot="avatar-fallback"]')
  ).toHaveCount(2)
  await expect(row.getByText("E2", { exact: true })).toBeVisible()
  await expect(row).not.toContainText("Sin asignar")

  await unarchiveTask(page, row)
  await expect(row).toHaveCount(0)
  await openFilter(page).click()
  await expect(row).toBeVisible()

  // Non-repeating: unarchive spawns nothing — the task is zero-open with
  // its closed history and the Reopen control.
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")
  const unarchived = await openTaskFromTable(page, taskName)
  const personFinal = personRows(unarchived)
  await expect(personFinal).toHaveCount(1)
  await expect(personFinal).toContainText("Cancelado")
  await expect(
    personFinal.getByRole("button", { name: "Reabrir" })
  ).toBeVisible()
  await closeTaskDetail(page, unarchived)

  // The form seeds from the roster, not from open rows: a zero-open task
  // still shows its assignee.
  const dialog = await openEdit(page, row)
  await expect(
    dialog.getByRole("button", { name: "Eliminar E2E Collaborator" })
  ).toBeVisible()
  await dialog.getByRole("button", { name: "Cancelar" }).click()
  await expect(dialog).toBeHidden()
})

test("date-edit spawn opens only for active assignees", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter dateedit ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  // One-day schedule in the past: closing an occurrence cannot spawn a
  // successor, so a single close leaves the task zero-open.
  await createDailyRepeatingTask(page, {
    name: taskName,
    assignees: [COLLABORATOR, OWNER],
    startDate: daysFromNow(-3),
    endDate: daysFromNow(-3),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row).toContainText("2 abiertas")

  // Unassign the collaborator (membership gone), then close the owner's
  // occurrence: zero-open, one active assignee left.
  const dialog = await openEdit(page, row)
  await removeAssigneeAsCancelled(page, dialog)
  await saveEdit(page, dialog)
  await expect(row).toContainText("1 abierta")

  const detail = await openTaskFromTable(page, taskName)
  const ownerRow = personRows(detail, "user1@test.local")
  await expect(ownerRow).toHaveCount(1)
  await ownerRow.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await expect(
    page.getByText("Estado actualizado").first()
  ).toBeVisible()
  await closeTaskDetail(page, detail)
  await expect(row).not.toContainText("abierta")
  await expect(row).toContainText("2 cerradas")

  // Moving the due date out opens a fresh row for the owner only.
  const edit = await openEdit(page, row)
  await changeDueDate(page, edit, daysFromNow(10))
  await expect(row).toContainText("1 abierta")
  await expect(row).toContainText("2 cerradas")
  const reopened = await openTaskFromTable(page, taskName)
  await expect(
    personRows(reopened, "user1@test.local").getByRole("combobox")
  ).toHaveCount(1)
  await expect(
    personRows(reopened).getByRole("combobox")
  ).toHaveCount(0)
  await closeTaskDetail(page, reopened)
})

test("a removed project member never spawns on a later date change", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter removedmember ${Date.now()}`
  await signInAs("user1")
  // A project no parallel spec shares: user4 joins and leaves here only.
  await page.goto(`${EMPTY_PROJECT_URL}/personas`)
  await page.getByPlaceholder("Agregar colaborador...").fill("user4")
  await page.getByRole("option", { name: /user4@test\.local/ }).click()
  await page
    .getByRole("button", { name: "Invitar", disabled: false })
    .click()
  await expect(page.getByText("Colaborador agregado")).toBeVisible()

  await page.goto(EMPTY_PROJECT_URL)
  await createDailyRepeatingTask(page, {
    name: taskName,
    assignees: [/user4@test\.local/],
    startDate: daysFromNow(-3),
    endDate: daysFromNow(-3),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 abierta")

  // Removing the person from the project cancels their open assignment
  // and drops their roster row.
  await page.goto(`${EMPTY_PROJECT_URL}/personas`)
  await page
    .getByRole("button", { name: "Eliminar a user4@test.local" })
    .click()
  const confirm = page.getByRole("dialog", { name: "¿Eliminar miembro?" })
  await expect(confirm).toBeVisible()
  await confirm.getByRole("button", { name: "Eliminar" }).click()
  await expect(page.getByText("Colaborador eliminado")).toBeVisible()

  await page.goto(EMPTY_PROJECT_URL)
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")

  // The date change finds no active assignee: nothing spawns.
  const dialog = await openEdit(page, row)
  await changeDueDate(page, dialog, daysFromNow(10))
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")
})

test("adding an assignee to a repeating task with an in-range date opens their assignment", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter addassignee ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createDailyRepeatingTask(page, {
    name: taskName,
    startDate: new Date(),
    endDate: daysFromNow(30),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row).toContainText("Sin asignar")

  const dialog = await openEdit(page, row)
  await dialog.getByRole("button", { name: "Agregar asignado" }).click()
  await page
    .getByRole("menuitemcheckbox", { name: COLLABORATOR })
    .click()
  await saveEdit(page, dialog)

  await expect(row).toContainText("1 abierta")
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  await expect(person.getByRole("combobox")).toHaveCount(1)
  await closeTaskDetail(page, detail)
})

test("an all-day assignment row shows only the date, not a time", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter allday ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  const dialog = await openCreateDialog(page)
  await fillDetails(page, dialog, taskName, [COLLABORATOR])
  await dialog.getByRole("switch", { name: "Repetir esta tarea" }).click()
  // "Todo el día" is the default — leave it on: all-day rows must not show
  // the 05:00 timestamp their midnight slot is stored as.
  await dialog.getByLabel("Fecha de inicio").fill(toDateInput(daysFromNow(2)))
  await dialog
    .getByLabel("Fecha de vencimiento")
    .fill(toDateInput(daysFromNow(30)))
  await dialog.getByLabel("Frecuencia").click()
  await page.getByRole("option", { name: "Diaria" }).click()
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Tarea creada").first()).toBeVisible()

  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toContainText("1 abierta")
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  // The occurrence line is the date value itself — no nested label.
  const label = (
    (await assignmentOccurrence(person).textContent()) ?? ""
  ).trim()
  expect(label).toMatch(/\d{1,2}\s+\w+/)
  expect(label).not.toContain(":")
  await closeTaskDetail(page, detail)
})

test("the Open view orders by due date descending regardless of status", async ({
  page,
  signInAs,
}) => {
  const stamp = Date.now()
  const tomorrowName = `E2E filter tomorrow ${stamp}`
  const laterName = `E2E filter later ${stamp}`
  const pastName = `E2E filter past ${stamp}`

  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createOneOffTask(page, {
    name: tomorrowName,
    day: daysFromNow(1),
  })
  await createOneOffTask(page, { name: laterName, day: daysFromNow(3) })
  // Due yesterday with nobody open: still a working task under Open.
  await createOneOffTask(page, { name: pastName, day: daysFromNow(-1) })

  await expect(openFilter(page)).toHaveAttribute("aria-pressed", "true")
  const tomorrowRow = page.getByRole("row", {
    name: new RegExp(tomorrowName),
  })
  const laterRow = page.getByRole("row", { name: new RegExp(laterName) })
  const pastRow = page.getByRole("row", { name: new RegExp(pastName) })
  await expect(tomorrowRow).toBeVisible()
  await expect(laterRow).toBeVisible()
  await expect(pastRow).toBeVisible()

  const indexes = await page
    .getByRole("row")
    .evaluateAll(
      (rows, names) =>
        names.map((name) =>
          rows.findIndex((row) =>
            (row.textContent ?? "").includes(name)
          )
        ),
      [laterName, tomorrowName, pastName]
    )
  expect(indexes[0]).toBeGreaterThan(-1)
  expect(indexes[1]).toBeGreaterThan(indexes[0])
  expect(indexes[2]).toBeGreaterThan(indexes[1])
})

/** The one open occurrence among a repeating task's person rows. */
function openOccurrenceRow(page: Page, person: Locator): Locator {
  return person.filter({ has: page.getByRole("combobox") })
}

/**
 * Close the open occurrence and wait for the spawn commit: the closed row
 * is absorbed into the (still mounted) history section and the successor
 * takes its place, so the person rows grow by exactly one.
 */
async function closeOpenOccurrence(
  page: Page,
  person: Locator,
  rowsBefore: number
): Promise<void> {
  const open = openOccurrenceRow(page, person)
  await pinRow(open)
  await open.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await expect(person).toHaveCount(rowsBefore + 1)
  await expect(open).toHaveCount(1)
}

test("closed assignment history pages ten rows at a time", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(90_000)
  const taskName = `E2E filter paging ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  const windowEnd = daysFromNow(30)
  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: new Date(),
    endDate: windowEnd,
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row.getByLabel("Recurrente")).toBeVisible()

  // Display split: the index due cell reads the task's own due date (the
  // window end, 30 days out), not the lead occurrence's date. Read it
  // before opening the panel — the modal sheet hides the index from role
  // locators.
  const dueCell = (await row.locator("td").nth(3).textContent()) ?? ""
  const windowDay = new Intl.DateTimeFormat("es-ES", {
    month: "short",
    day: "numeric",
  }).format(windowEnd)
  expect(dueCell).toContain(windowDay)

  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  const open = openOccurrenceRow(page, person)
  const occurrence = assignmentOccurrence(open)

  // An assignment line shows its own occurrence due time and never a range.
  const occurrenceCell = (await occurrence.textContent()) ?? ""
  expect(occurrenceCell).not.toContain(":")
  expect(occurrenceCell).not.toContain("–")

  // Close the open occurrence 11 times: every close spawns the next day's
  // successor, which is the row closed next. The last window read is the
  // row closed last: the newest history entry. The panel stays mounted,
  // so each closed row is absorbed as it happens.
  let lastClosedWindow = ""
  for (let i = 0; i < 11; i++) {
    const before = await occurrence.textContent()
    if (!before) throw new Error("occurrence line had no text")
    lastClosedWindow = before
    await closeOpenOccurrence(page, person, i + 1)
  }

  // The index status cell carries the task-level terminal total — all 11
  // closed rows (a server-side count, never a count of loaded rows) —
  // beside the single open successor. The index is inert behind the modal
  // panel, so read its row with CSS.
  await expect(visibleRow(page, taskName)).toContainText("1 abierta")
  await expect(visibleRow(page, taskName)).toContainText("11 cerradas")

  // A fresh mount shows only the open successor: closed history loads
  // through Load More, ten at a time, appended below it. Reloading on the
  // task route remounts the panel from the server seed.
  await page.reload()
  const fresh = page.getByRole("dialog", { name: taskName, exact: true })
  await expect(fresh).toBeVisible()
  const personFresh = personRows(fresh)
  await expect(personFresh).toHaveCount(1)
  await expect(personFresh.getByRole("combobox")).toHaveCount(1)
  const loadMore = fresh.getByRole("button", { name: "Cargar más" })
  await expect(loadMore).toBeVisible()
  await loadMore.click()
  await expect(personFresh).toHaveCount(11)
  await expect(personFresh.getByRole("combobox")).toHaveCount(1)
  await loadMore.click()
  await expect(personFresh).toHaveCount(12)
  await expect(loadMore).toHaveCount(0)

  // Newest first (createdAt DESC): the first appended row is the
  // occurrence closed last, with the older page below it instead of
  // above; the open successor still leads the block.
  await expect(assignmentOccurrence(personFresh.nth(1))).toHaveText(
    lastClosedWindow
  )

  // Newest first across the whole merged closed region too: the section
  // re-sorts everything it renders by startDate DESC (sortClosedRows),
  // so the two fetched pages' order can never leak into the display.
  // The spawn loop gives strictly ordered occurrence days.
  const closedDays: number[] = []
  const personCount = await personFresh.count()
  for (let i = 1; i < personCount; i++) {
    const cell = await assignmentOccurrence(personFresh.nth(i)).textContent()
    closedDays.push(occurrenceStart(cell ?? ""))
  }
  expect(closedDays).toHaveLength(11)
  for (let i = 1; i < closedDays.length; i++) {
    expect(closedDays[i]).toBeLessThan(closedDays[i - 1])
  }
  await closeTaskDetail(page, fresh)
})

test("closing after an exhausted history re-arms Load More for the new row", async ({
  page,
  signInAs,
}) => {
  // The heaviest scenario in this file (11 closes + Load More clicks
  // + a reload): under full-suite load the dev server pushes it past the
  // 45s default before the decisive close runs.
  test.setTimeout(120_000)
  const taskName = `E2E filter rearm ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: new Date(),
    endDate: daysFromNow(30),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)

  // Close the open occurrence ten times: ten closed rows fill exactly
  // one history page.
  for (let i = 0; i < 10; i++) {
    await closeOpenOccurrence(page, person, i + 1)
  }
  await expect(visibleRow(page, taskName)).toContainText("10 cerradas")

  // A fresh mount (reload on the task route) shows only the open
  // successor; one click fetches all ten closed rows and the button goes.
  await page.reload()
  const fresh = page.getByRole("dialog", { name: taskName, exact: true })
  await expect(fresh).toBeVisible()
  const personFresh = personRows(fresh)
  await expect(personFresh).toHaveCount(1)
  const loadMore = fresh.getByRole("button", { name: "Cargar más" })
  await expect(loadMore).toBeVisible()
  await loadMore.click()
  await expect(personFresh).toHaveCount(11)
  await expect(loadMore).toHaveCount(0)

  // Close the open successor: the spawn inserts fresh history — now
  // eleven closed rows, one page beyond what the section displays.
  // Drain the toasts first: a stack still on screen can sit on top of
  // the options portal mid-click.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)

  const open = openOccurrenceRow(page, personFresh)
  await pinRow(open)
  const justClosedWindow = await assignmentOccurrence(open).textContent()
  if (!justClosedWindow) throw new Error("occurrence line had no text")
  await open.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()

  // The just-closed row is visible WITHOUT any click: the section
  // absorbed the open→terminal transition at pend (the copy persists
  // past the spawn commit). History loads only on Load More, so the
  // close itself issues no history request and the ten previously
  // fetched rows keep their place (nth(1): the open successor leads,
  // the newest closed row is first in the sorted closed region).
  await expect(personFresh).toHaveCount(12)
  await expect(open).toHaveCount(1)
  await expect(personFresh.nth(1)).toContainText(justClosedWindow)

  // The signature reset re-arms the button: eleven closed rows are one
  // page beyond the ten the section had paged before the close, and the
  // offset restarts at 0.
  await expect(loadMore).toBeVisible()
  await loadMore.click()
  // Offset 0 returns the ten newest closed rows — the absorbed one
  // plus nine already displayed — so the page dedupes to nothing and
  // the count holds; hasMore stays true (eleven closed rows in all).
  await expect(personFresh).toHaveCount(12)
  await expect(personFresh.nth(1)).toContainText(justClosedWindow)
  await expect(loadMore).toBeVisible()
  // The second click pages the last row (offset 10): already
  // displayed → deduped again, hasMore false, the button leaves.
  await loadMore.click()
  await expect(loadMore).toHaveCount(0)
  await expect(personFresh).toHaveCount(12)
  await expect(personFresh.nth(1)).toContainText(justClosedWindow)
  await closeTaskDetail(page, fresh)
})

test("a repeating close keeps its closed badge while history is blocked", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter absorb ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: new Date(),
    endDate: daysFromNow(30),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)

  // Block the history section's fetches (their arguments carry
  // limit/offset) before the close: the closed row that appears must
  // come from the section absorbing the open→terminal transition — and
  // the section issues no history request at all (closed history loads
  // only on Load More), so nothing even reaches the route.
  let blockedHistoryFetches = 0
  await page.route("**/*", async (route) => {
    if (isHistoryCall(route.request())) {
      blockedHistoryFetches += 1
      await route.abort()
      return
    }
    await route.continue()
  })

  // Drain the creation toasts: the next success toast is this close's
  // settle, which fires once the spawn commit has landed.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)

  await pinRow(person.first())
  await person.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await expect(
    page.getByText("Estado actualizado").first()
  ).toBeVisible()

  // Post-commit the store holds only the open successor and no
  // history request was issued: the closed badge on screen is the
  // absorbed copy, beside the successor's open select — and it is the
  // only closed row (the pre-existing history never loaded).
  await expect(person).toHaveCount(2)
  await expect(person.getByRole("combobox")).toHaveCount(1)
  await expect(
    person.filter({ hasText: "Completado" })
  ).toHaveCount(1)
  expect(blockedHistoryFetches).toBe(0)
})

test("a close surfaces only the session-closed row, never old history", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter no stale history ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: new Date(),
    endDate: daysFromNow(30),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  const open = openOccurrenceRow(page, person)
  const occurrence = assignmentOccurrence(open)

  // Old closed history: two closes, then a reload so the section mounts
  // fresh — two closed rows exist server-side while the panel shows
  // only the open successor. No Load More click anywhere below.
  const oldWindows: string[] = []
  for (let i = 0; i < 2; i++) {
    const before = await occurrence.textContent()
    if (!before) throw new Error("occurrence line had no text")
    oldWindows.push(before)
    await closeOpenOccurrence(page, person, i + 1)
  }
  await expect(visibleRow(page, taskName)).toContainText("2 cerradas")
  await page.reload()
  const fresh = page.getByRole("dialog", { name: taskName, exact: true })
  await expect(fresh).toBeVisible()
  const personFresh = personRows(fresh)
  await expect(personFresh).toHaveCount(1)
  const openFresh = openOccurrenceRow(page, personFresh)
  const occurrenceFresh = assignmentOccurrence(openFresh)

  // Drain the creation/close toasts: the next success toast is this
  // close's settle, which lands once the spawn commit has landed.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)

  // Listen BEFORE the close so even a pend-time history request cannot
  // slip past the wait.
  const historyResponse = page
    .waitForResponse((response) => isHistoryCall(response.request()), {
      timeout: 5_000,
    })
    .catch(() => null)

  await pinRow(openFresh)
  const justClosedWindow = await occurrenceFresh.textContent()
  if (!justClosedWindow) throw new Error("occurrence line had no text")
  await openFresh.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await expect(personFresh).toHaveCount(2)
  await expect(openFresh).toHaveCount(1)

  // The close issues NO history request: history loads only on Load
  // More.
  expect(await historyResponse).toBeNull()

  // The just-closed row IS visible — through absorption alone — and it
  // is the ONLY closed row on screen: three closed rows exist on the
  // server (two old + this one), zero Load More clicks have happened,
  // so the two pre-existing rows must still be behind the button.
  await expect(personFresh.nth(1)).toContainText(justClosedWindow)
  for (const oldWindow of oldWindows) {
    await expect(personFresh.filter({ hasText: oldWindow })).toHaveCount(0)
  }
  await expect(
    fresh.getByRole("button", { name: "Cargar más" })
  ).toBeVisible()
})

test("a removed assignee can be reassigned with the closed row in history", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter removed ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  await createOneOffTask(page, {
    name: taskName,
    assignee: true,
    day: new Date(),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()

  // Removal through the wizard closes the assignment with no spawn.
  const firstEdit = await openEdit(page, row)
  await removeAssigneeAsCancelled(page, firstEdit)
  await saveEdit(page, firstEdit)

  // Zero-open lingering task: the summary shows only the closed count,
  // plus a closed row with Reopen.
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 cerrada")
  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await expect(person).toHaveCount(1)
  await expect(person).toContainText("Cancelado")
  await expect(
    person.getByRole("button", { name: "Reabrir" })
  ).toBeVisible()
  await expect(person.getByRole("combobox")).toHaveCount(0)
  await closeTaskDetail(page, detail)

  // Reassign the same member: membership returns (a removed person is
  // re-selectable) and their open row lands beside the old cancelled
  // row — non-repeating tasks load full history, so both show
  // immediately and there is no Load More control.
  const secondEdit = await openEdit(page, row)
  await secondEdit
    .getByRole("button", { name: "Agregar asignado" })
    .click()
  await page
    .getByRole("menuitemcheckbox", { name: COLLABORATOR })
    .click()
  await saveEdit(page, secondEdit)

  const reopened = await openTaskFromTable(page, taskName)
  const personAgain = personRows(reopened)
  await expect(personAgain).toHaveCount(2)
  await expect(personAgain.getByRole("combobox")).toHaveCount(1)
  await expect(personAgain.filter({ hasText: "Por hacer" })).toHaveCount(1)
  await expect(personAgain.filter({ hasText: "Cancelado" })).toHaveCount(1)
  await expect(
    personAgain.getByRole("button", { name: "Reabrir" })
  ).toHaveCount(1)
  await expect(
    reopened.getByRole("button", { name: "Cargar más" })
  ).toHaveCount(0)
  await closeTaskDetail(page, reopened)
  await expect(row).toContainText("1 abierta")
})

test("the Archived filter has its own empty message", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter empty ${Date.now()}`
  await signInAs("user1")
  // A fresh project no parallel spec archives into: the Roles project
  // collects archived work from the other specs during the same run.
  await page.goto(EMPTY_PROJECT_URL)

  // Give the Open side content, so the message below can only be the
  // Archived filter's own empty state.
  await createOneOffTask(page, { name: taskName, day: new Date() })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(page.getByText("No hay tareas aún")).toHaveCount(0)

  await archivedFilter(page).click()
  await expect(archivedFilter(page)).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(
    page.getByText("Aún no hay tareas archivadas")
  ).toBeVisible()
  await expect(row).toHaveCount(0)

  await openFilter(page).click()
  await expect(row).toBeVisible()
})

test("a plain save after unarchive never reopens work, and extending the due date spawns from today", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter noreopen ${Date.now()}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  // A one-day schedule in the past with a 00:01 slot: a close spawns no
  // successor, and archive preserves that past due date, so the next slot
  // (tomorrow) is out of range and the task unarchives with zero open rows.
  await createDailyRepeatingTask(page, {
    name: taskName,
    assignee: true,
    startDate: daysFromNow(-3),
    endDate: daysFromNow(-3),
    startTime: "00:01",
    endTime: "00:02",
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 abierta")

  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail)
  await pinRow(person)
  await person.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await expect(page.getByText("Estado actualizado").first()).toBeVisible()
  await closeTaskDetail(page, detail)
  await expect(row).not.toContainText("abierta")

  // The only row is already terminal, so there is no open work to close:
  // Archive skips the disposition dialog and archives immediately.
  await clickRowAction(row, "Archivar")
  await expect(
    page.getByRole("dialog", { name: "¿Archivar tarea?" })
  ).toHaveCount(0)
  await expect(page.getByText("Tarea archivada").first()).toBeVisible()
  await archivedFilter(page).click()
  await expect(row).toBeVisible()
  await unarchiveTask(page, row)
  await openFilter(page).click()
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")

  // A plain save (no date edit) keeps the preserved due date untouched:
  // it never reopens work.
  const plain = await openEdit(page, row)
  await saveEdit(page, plain)
  await expect(row).toContainText("1 cerrada")
  await expect(row).not.toContainText("abierta")

  // Extending the due date is the way back: the new occurrence starts
  // from today, never at the task's original (past) start date.
  const edit = await openEdit(page, row)
  await changeDueDate(page, edit, daysFromNow(10))
  await expect(row).toContainText("1 abierta")
  const reopened = await openTaskFromTable(page, taskName)
  const open = openOccurrenceRow(page, personRows(reopened))
  await expect(open).toHaveCount(1)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const startCell = await assignmentOccurrence(open).textContent()
  expect(occurrenceStart(startCell ?? "")).toBeGreaterThanOrEqual(
    today.getTime()
  )
  await closeTaskDetail(page, reopened)
})

test("a project owner's own repeating occurrence spawns a successor when closed", async ({
  page,
  signInAs,
}) => {
  const taskName = `E2E filter ownerspawn ${Date.now()}`
  await signInAs("user1")
  // user1 is this project's primary owner and holds no membership row.
  await page.goto(EMPTY_PROJECT_URL)

  await createDailyRepeatingTask(page, {
    name: taskName,
    assignees: [OWNER],
    startDate: new Date(),
    endDate: daysFromNow(30),
  })
  const row = page.getByRole("row", { name: new RegExp(taskName) })
  await expect(row).toBeVisible()
  await expect(row).toContainText("1 abierta")

  const detail = await openTaskFromTable(page, taskName)
  const person = personRows(detail, "user1@test.local")
  await expect(person).toHaveCount(1)
  await pinRow(person)
  await person.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()

  // The toast lands only once the close spawned the owner's successor.
  await expect(
    page.getByText("Siguiente ocurrencia creada").first()
  ).toBeVisible()
  await expect(openOccurrenceRow(page, person)).toHaveCount(1)
  await closeTaskDetail(page, detail)
  await expect(row).toContainText("1 abierta")
  await expect(row).toContainText("1 cerrada")
})

test("switching filters keeps the route-driven detail open over either view", async ({
  page,
  signInAs,
}) => {
  const stamp = Date.now()
  const openName = `E2E state open ${stamp}`
  const archivedName = `E2E state archived ${stamp}`
  await signInAs("user1")
  await page.goto(PROJECT_URL)

  // One open task and one archived task, so each filter renders its own
  // TasksTable and the detail can be checked over both.
  await createOneOffTask(page, {
    name: openName,
    assignee: true,
    day: daysFromNow(2),
  })
  await createOneOffTask(page, {
    name: archivedName,
    assignee: true,
    day: daysFromNow(3),
  })
  const openRow = page.getByRole("row", { name: new RegExp(openName) })
  const archivedRow = page.getByRole("row", {
    name: new RegExp(archivedName),
  })
  // Both creations show the same "Tarea creada" toast, so that toast does
  // not prove this second task committed. The row carries the optimistic
  // temp id until the server swaps it for the real one; archiving before
  // that would send the temp id to the server.
  await expect(archivedRow).toHaveAttribute(
    "data-task-id",
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
  )
  // Archive inline rather than via the toast-waiting helper: under full
  // suite load a delayed sonner toast can flake, while the optimistic
  // store update that moves the row is the signal this test cares about.
  await clickRowAction(archivedRow, "Archivar")
  const archiveDialog = page.getByRole("dialog", { name: "¿Archivar tarea?" })
  await expect(archiveDialog).toBeVisible()
  await archiveDialog
    .getByRole("button", { name: "Marcar como finalizada" })
    .click()
  await expect(archiveDialog).toBeHidden()
  // The optimistic removal waits on the server commit; under full-suite load
  // that round trip can outlast the default assertion timeout.
  await expect(archivedRow).toHaveCount(0, { timeout: 20_000 })

  // Open the open task's detail, then switch the filter behind it: the
  // panel reads the store, not the filtered view, so it stays open while
  // the index swaps which rows it shows.
  const detail = await openTaskFromTable(page, openName)
  await expect(personRows(detail)).toHaveCount(1)
  await clickFilterBehindSheet(page, "Archivadas")
  await expect(detail).toBeVisible()
  await expect(page).toHaveURL(TASK_ROUTE)
  // The Archived view's row is on screen behind the panel; the Open
  // view's row is hidden with its Activity view (CSS: the index is inert
  // to role locators while the modal panel is open).
  await expect(visibleRow(page, archivedName)).toHaveCount(1)
  await expect(visibleRow(page, openName)).toHaveCount(0)

  // Back to Open: the same detail is still there over the open row.
  await clickFilterBehindSheet(page, "Abiertas")
  await expect(detail).toBeVisible()
  await expect(visibleRow(page, openName)).toHaveCount(1)
  await closeTaskDetail(page, detail)
  await expect(openRow).toBeVisible()

  // The archived task opens its own detail from the Archived view.
  await archivedFilter(page).click()
  await expect(archivedRow).toBeVisible()
  const archivedDetail = await openTaskFromTable(page, archivedName)
  await expect(personRows(archivedDetail)).toHaveCount(1)
  await closeTaskDetail(page, archivedDetail)
  await expect(archivedRow).toBeVisible()
})

test("a collaborator never sees a Reopen control", async ({
  page,
  signInAs,
}) => {
  await signInAs("user2")
  await page.goto(PROJECT_URL)

  // getProjectContext is owner/admin-only: the project route renders the
  // 403 page for a collaborator, so the Tasks card — and any Reopen
  // control on it — is unreachable without weakening the server guard.
  await expect(page.getByRole("heading", { name: "403" })).toBeVisible()
  await expect(
    page.getByText("No tienes acceso a esta página.")
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Reabrir" })
  ).toHaveCount(0)
  await expect(
    page.getByRole("button", { name: "Agregar Tarea" })
  ).toHaveCount(0)
})