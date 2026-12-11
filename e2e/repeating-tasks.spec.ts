import { test, expect } from "./fixtures"
import { assignmentItem, openTaskFromTable } from "./helpers/task-list"

const PROJECT_ID = "10000000-0000-4000-8000-000000000001"
const PROJECT_URL = `/app/proyectos/${PROJECT_ID}`
const TASK_NAME = "E2E weekly report"

test("completing a repeating occurrence spawns the next one", async ({
  page,
  signInAs,
}) => {
  await signInAs("user2")
  await page.goto("/app/mis-tareas")

  const activeRow = page.getByRole("row", { name: new RegExp(TASK_NAME) })
  await expect(activeRow).toBeVisible()
  await expect(activeRow.getByText("Recurrente")).toBeVisible()

  // The owner closes the occurrence; the repeat cascade creates the next.
  await signInAs("admin")
  await page.goto(PROJECT_URL)
  const detail = await openTaskFromTable(page, TASK_NAME)
  const assignee = assignmentItem(detail, "user2@test.local")
  await assignee.getByRole("combobox").click()
  await page.getByRole("option", { name: "Completado" }).click()
  await assignee.getByRole("button", { name: "Guardar" }).click()
  // The row flips optimistically; the toast only lands once the action has
  // committed the completion AND spawned the next occurrence.
  await expect(page.getByText("Siguiente ocurrencia creada")).toBeVisible()
  // The task stays under Open: the closed occurrence joins the other
  // closed rows in the detail's first page, beside the fresh open one,
  // which holds the only status select.
  const occurrenceRows = assignmentItem(detail, "user2@test.local")
  expect(await occurrenceRows.count()).toBeGreaterThanOrEqual(2)
  await expect(occurrenceRows.getByRole("combobox")).toHaveCount(1)
  await expect(occurrenceRows.filter({ hasText: "Completado" }).first()).toBeVisible()

  // The assignee: the closed occurrence is in Past, the fresh one in Active.
  await signInAs("user2")
  await page.goto("/app/mis-tareas")
  // Earlier runs may have completed more than one occurrence, so assert at
  // least one row in each view rather than an exact total.
  await expect(
    page.getByRole("row", { name: new RegExp(TASK_NAME) }).first()
  ).toBeVisible()

  await page.getByRole("tab", { name: "Pasadas" }).click()
  await page.waitForURL("**view=past")
  // Earlier runs may have completed more than one occurrence, so assert at
  // least one row in each view rather than an exact total.
  await expect(
    page.getByRole("row", { name: new RegExp(TASK_NAME) }).first()
  ).toBeVisible()
})
