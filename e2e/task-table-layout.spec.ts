import { test, expect } from "./fixtures"
import {
  assignmentItem,
  assignmentOccurrence,
  closeTaskDetail,
  openTaskFromTable,
} from "./helpers/task-list"

const PROJECT_ID = "10000000-0000-4000-8000-000000000001"
const PROJECT_URL = `/app/proyectos/${PROJECT_ID}`

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

test("opening the task route does not reflow the tasks table", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(120_000)
  const taskName = `E2E task layout with a deliberately long name ${Date.now()}`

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
  await dialog.getByLabel("Fecha de vencimiento").fill(toDateInput(new Date()))
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Tarea creada")).toBeVisible({ timeout: 20_000 })
  await page.reload()

  const taskRow = page.getByRole("row", { name: new RegExp(taskName) })
  // The title is plain text (no caret); a long name still wraps inside the
  // fixed name column.
  const titleBox = await taskRow
    .getByText(taskName, { exact: true })
    .boundingBox()
  expect(titleBox?.height ?? 0).toBeGreaterThan(24)
  const nameColumnWidth = (
    await taskRow.getByRole("cell").nth(0).boundingBox()
  )?.width
  expect(nameColumnWidth ?? 999).toBeLessThan(220)

  const centerDiffs = await Promise.all([
    taskRow.getByRole("cell").nth(1).evaluate((cell) => {
      const child = cell.firstElementChild?.firstElementChild
      if (!child) return 999
      const cellBox = cell.getBoundingClientRect()
      const childBox = child.getBoundingClientRect()
      return Math.abs(
        cellBox.left + cellBox.width / 2 - (childBox.left + childBox.width / 2)
      )
    }),
    taskRow.getByRole("cell").nth(5).evaluate((cell) => {
      const child = cell.firstElementChild?.firstElementChild
      if (!child) return 999
      const cellBox = cell.getBoundingClientRect()
      const childBox = child.getBoundingClientRect()
      return Math.abs(
        cellBox.left + cellBox.width / 2 - (childBox.left + childBox.width / 2)
      )
    }),
  ])
  expect(centerDiffs.every((diff) => diff < 4)).toBe(true)

  const widthsBefore = await taskRow
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.map((cell) => Math.round(cell.getBoundingClientRect().width))
    )

  // Opening the task route intercepts the navigation: the detail panel
  // slides over the still-mounted index, so no column moves. The index is
  // inert behind the modal panel, so measure it again after closing.
  const detail = await openTaskFromTable(page, taskName)

  // The assignment detail lives in the panel now, as a list item — the
  // assignee/name block stays left-aligned inside the row.
  const assignment = assignmentItem(detail, "user1@test.local")
  const assigneeInset = await assignment.evaluate((li) => {
    const child = li.firstElementChild
    if (!child) return 999
    return (
      child.getBoundingClientRect().left - li.getBoundingClientRect().left
    )
  })
  expect(assigneeInset).toBeLessThan(40)

  // The occurrence carries its own status select, due line, cost and the
  // placeholder-labelled comment with Save.
  await expect(assignment.getByRole("combobox")).toBeVisible()
  await expect(assignmentOccurrence(assignment)).toBeVisible()
  await expect(
    assignment.getByRole("textbox", { name: "Costo" })
  ).toBeVisible()
  await expect(
    assignment.getByRole("textbox", { name: "Comentarios" })
  ).toHaveAttribute("placeholder", "Comentarios")
  await expect(
    assignment.getByRole("button", { name: "Guardar" })
  ).toBeVisible()

  // The status summary only reports open and closed counts, not detail
  // labels: blocking the assignment keeps the task "1 abierta".
  await assignment.getByRole("combobox").click()
  await page.getByRole("option", { name: "Bloqueado" }).click()
  await assignment.getByRole("button", { name: "Guardar" }).click()
  await expect(page.getByText("Estado actualizado").first()).toBeVisible()

  await closeTaskDetail(page, detail)

  const widthsAfter = await taskRow
    .getByRole("cell")
    .evaluateAll((cells) =>
      cells.map((cell) => Math.round(cell.getBoundingClientRect().width))
    )
  expect(widthsAfter).toEqual(widthsBefore)

  // Headers must not overlap or overflow; scope to this row's table because
  // TasksCard mounts both the Open and Archived tables.
  const headers = await taskRow.evaluate((row) => {
    const cells = Array.from(
      row.closest("table")!.querySelectorAll("thead th")
    )
    return {
      overlap: cells.slice(1).map(
        (cell, index) =>
          cells[index].getBoundingClientRect().right -
          cell.getBoundingClientRect().left
      ),
      overflow: cells.map((cell) => cell.scrollWidth - cell.clientWidth),
    }
  })
  expect(headers.overlap.every((overlap) => overlap <= 1)).toBe(true)
  expect(headers.overflow.every((overflow) => overflow <= 1)).toBe(true)

  // Due date is the index's fourth column; the status summary stays a count.
  await expect(taskRow.getByRole("cell").nth(3)).toBeVisible()
  await expect(taskRow).toContainText("1 abierta")
  await expect(taskRow).not.toContainText("bloqueada")

  await page.screenshot({ path: "/tmp/task-table-index.png" })
})