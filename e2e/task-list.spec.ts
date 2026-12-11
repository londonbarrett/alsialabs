import type { Locator, Page } from "@playwright/test"
import { test, expect } from "./fixtures"
import {
  assignmentItem,
  closeTaskDetail,
  selectTask,
  taskItem,
} from "./helpers/task-list"

// The list, the bottom-sheet detail and the floating add button are the
// mobile presentation, so the whole spec runs at a phone viewport. Desktop
// keeps the original table, which the table-driven specs exercise.

/** Opens a closed row's action dropdown (the inline icons are desktop-only). */
async function openAssignmentActions(assignment: Locator) {
  await assignment
    .getByRole("button", { name: /Acciones para/ })
    .click()
}
test.use({ viewport: { width: 390, height: 844 } })

/**
 * The roles project of the E2E seed (lib/drizzle/seed-e2e.ts) and the task
 * it holds.
 */
const PROJECT_URL =
  "/app/proyectos/10000000-0000-4000-8000-000000000001"
/** No other spec writes into this project, so it stays empty for the suite. */
const EMPTY_PROJECT_URL =
  "/app/proyectos/10000000-0000-4000-8000-00000000000a"
const SEEDED_TASK = "E2E plan the launch"
const SEEDED_TASK_ID = "10000000-0000-4000-8000-000000000002"
/** Selection is a real route now: no `?task=` query param anywhere. */
const SEEDED_TASK_URL = `${PROJECT_URL}/tasks/${SEEDED_TASK_ID}`
/** Any task detail route of this project, whatever the task id. */
const TASK_ROUTE = new RegExp(`${PROJECT_URL}/tasks/[^/]+$`)
/** The seeded task belongs to the collaborator, whose email the detail shows. */
const SEEDED_ASSIGNEE = "user2@test.local"
/** The manager of the project: an admin there, so it may edit the work. */
const MANAGER_EMAIL = "user1@test.local"

// The specs sign in as `user1`: the seeded roles project's admin.
//
// The store's super user cannot open a project at all — `resolveProjectAccess`
// gives a super user no role on a project it neither owns nor belongs to, so
// the project page answers 403 ("No tienes acceso a esta página"). A project
// admin is what the detail needs anyway: it may change any assignment's
// status, edit cost and comment, archive and delete a task.

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
}

function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

/** A name no other spec uses, so the tasks of this spec never collide. */
function taskName(purpose: string): string {
  return `E2E tasklist ${purpose} ${Date.now()}`
}

/** Creates a daily repeating task with an active schedule and one assignee. */
async function createRepeatingTask(
  page: Page,
  name: string
): Promise<void> {
  await page.locator('button.fixed[aria-label="Agregar Tarea"]').click()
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

/**
 * Creates a task through the wizard, assigned to the manager.
 *
 * Every test that writes owns its task: the seeded fixtures are shared with
 * the other specs, which run in parallel and change them.
 */
async function createTask(page: Page, name: string): Promise<void> {
  await page.locator('button.fixed[aria-label="Agregar Tarea"]').click()
  const dialog = page.getByRole("dialog", { name: "Agregar Tarea" })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel("Costo base por asignación").fill("100")
  await dialog.getByLabel("Nombre de la tarea").fill(name)
  await dialog.getByRole("button", { name: "Agregar asignado" }).click()
  await page
    .getByRole("menuitemcheckbox", { name: /user1@test\.local/ })
    .click()
  await dialog.getByRole("button", { name: "Continuar" }).click()
  await dialog
    .getByLabel("Fecha de vencimiento")
    .fill(toDateInput(daysFromNow(2)))
  await dialog.getByRole("button", { name: "Crear Tarea" }).click()
  await expect(dialog).toBeHidden()
  // The commit swaps the optimistic temp id for the real one: opening the
  // task route before it lands would name a row the server never knew about.
  await expect(page.getByText("Tarea creada").first()).toBeVisible()
}

/**
 * Clicks a button the open detail sheet covers.
 *
 * The sheet is modal: the list behind it is not pointer-reachable, and its
 * controls leave the accessibility tree, so a Playwright locator cannot even
 * find them. The click is dispatched on the DOM node instead — React's
 * handler still runs.
 */
async function clickButtonBehindSheet(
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
  expect(clicked, `no button "${label}" behind the sheet`).toBe(true)
}

/**
 * Clicks an action of one task's list row while the detail sheet is open.
 * Same reason as `clickButtonBehindSheet`: the row is out of reach. The row
 * is a plain div now, found through the leaf span that carries the task
 * name inside its link; the inline action buttons exist in the DOM at every
 * viewport (the dropdown is the mobile presentation of the same actions).
 */
async function clickTaskActionBehindSheet(
  page: Page,
  name: string,
  action: string
): Promise<void> {
  const clicked = await page.evaluate(
    ({ name, action }) => {
      const link = Array.from(document.querySelectorAll("a")).find(
        (a) =>
          Array.from(a.querySelectorAll("span")).some(
            (span) =>
              span.children.length === 0 &&
              span.textContent?.trim() === name
          )
      )
      const row = link?.parentElement
      const button = row?.querySelector(
        `button[aria-label="${CSS.escape(action)}"]`
      )
      if (!(button instanceof HTMLElement)) return false
      button.click()
      return true
    },
    { name, action }
  )
  expect(clicked, `no "${action}" action for "${name}"`).toBe(true)
}

/** The pressed state of a visibility filter, read behind the open sheet. */
async function filterPressed(
  page: Page,
  label: string
): Promise<string | null | undefined> {
  return page.evaluate((text) => {
    const button = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === text
    )
    return button?.getAttribute("aria-pressed")
  }, label)
}

test.describe("the task list", () => {
  test("the projects subheader links back to the projects list", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const breadcrumb = page.locator('[data-slot="page-header-section"]')
    await expect(breadcrumb).toBeVisible()
    await expect(breadcrumb).toHaveAttribute("href", "/app/proyectos")
    await breadcrumb.click()
    await expect(page).toHaveURL("/app/proyectos")
  })

  test("renders the tasks as a list, never as a table", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    await expect(taskItem(page, SEEDED_TASK)).toBeVisible()
    // The desktop table stays mounted but hidden below `md`, so it is out
    // of the accessibility tree: a phone never sees a table.
    await expect(page.getByRole("table")).toHaveCount(0)
  })

  test("drops the card chrome on a phone and keeps it on desktop", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    // The card is found through the view that is visible at each viewport:
    // the list row on a phone, the table on desktop (the list is hidden
    // there, so it cannot anchor the locator).
    const cardWith = (inner: Locator) =>
      page.locator('[data-slot="card"]').filter({ has: inner })
    const background = (card: Locator) =>
      card.evaluate((el) => getComputedStyle(el).backgroundColor)

    await page.setViewportSize({ width: 390, height: 844 })
    expect(
      await background(cardWith(taskItem(page, SEEDED_TASK)))
    ).toBe("rgba(0, 0, 0, 0)")

    await page.setViewportSize({ width: 1280, height: 800 })
    expect(
      await background(cardWith(page.getByRole("table")))
    ).not.toBe("rgba(0, 0, 0, 0)")
  })

  test("uses a centred filter and a floating add button on a phone", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    const card = page
      .locator('[data-slot="card"]')
      .filter({ has: taskItem(page, SEEDED_TASK) })
    const title = card
      .locator('[data-slot="card-title"] > span')
      .first()
    const filter = card.getByRole("group")
    const fab = page.locator('button.fixed[aria-label="Agregar Tarea"]')
    const addLabel = page.locator('[data-slot="add-task-label"]')
    const item = taskItem(page, SEEDED_TASK)

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(title).toBeHidden()
    await expect(fab).toBeVisible()
    await expect(addLabel).toBeVisible()
    await expect(item.getByRole("combobox")).toHaveCount(0)
    await expect(
      item.locator('[data-slot="badge"]').first()
    ).toBeVisible()
    const badgeOrder = await item
      .locator('[data-slot="task-badge-row"] [aria-label]')
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute("aria-label"))
      )
    expect(badgeOrder).toContain("Asignados")
    expect(badgeOrder).toContain("Prioridad")
    expect(badgeOrder.indexOf("Asignados")).toBeLessThan(
      badgeOrder.indexOf("Prioridad")
    )
    if (badgeOrder.includes("Vencido")) {
      expect(badgeOrder.indexOf("Asignados")).toBeLessThan(
        badgeOrder.indexOf("Vencido")
      )
      expect(badgeOrder.indexOf("Vencido")).toBeLessThan(
        badgeOrder.indexOf("Prioridad")
      )
    }
    if (badgeOrder.includes("Recurrente")) {
      expect(badgeOrder.indexOf("Prioridad")).toBeLessThan(
        badgeOrder.indexOf("Recurrente")
      )
    }

    const summaryOrder = await item
      .locator('[data-slot="task-summary-row"]')
      .evaluate((row) =>
        Array.from(row.children)
          .map((child) => ({
            label: child.getAttribute("aria-label"),
            icon: child.querySelector("svg") !== null,
          }))
          .filter((entry) => entry.label !== null)
      )
    expect(summaryOrder.map((entry) => entry.label)).toEqual([
      "Fecha de vencimiento",
      "Estado",
      "Costo total",
    ])
    expect(summaryOrder.every((entry) => entry.icon)).toBe(true)

    const menuButton = item.getByRole("button", {
      name: `Acciones para ${SEEDED_TASK}`,
    })
    // The title line is the link's first span: the name and the recurrence
    // badge. The action menu sits beside it, at the top-right of the row.
    const titleLine = item.locator("a > span").first()
    const titleBox = await titleLine.boundingBox()
    const menuBox = await menuButton.boundingBox()
    const itemBox = await item.boundingBox()
    expect(titleBox).not.toBeNull()
    expect(menuBox).not.toBeNull()
    expect(itemBox).not.toBeNull()
    expect(
      Math.abs(
        menuBox!.y +
          menuBox!.height / 2 -
          (titleBox!.y + titleBox!.height / 2)
      )
    ).toBeLessThan(20)
    expect(menuBox!.x + menuBox!.width).toBeGreaterThan(
      itemBox!.x + itemBox!.width - 16
    )
    expect(menuBox!.height).toBeLessThan(40)
    const summaryBox = await item
      .locator('[data-slot="task-summary-row"]')
      .boundingBox()
    expect(summaryBox!.width).toBeGreaterThan(itemBox!.width - 30)

    const fabBox = await fab.boundingBox()
    expect(fabBox?.width).toBe(56)
    expect(fabBox?.height).toBe(56)
    const box = await filter.boundingBox()
    const viewport = page.viewportSize()
    expect(box).not.toBeNull()
    expect(
      Math.abs(box!.x + box!.width / 2 - viewport!.width / 2)
    ).toBeLessThan(2)

    await page.setViewportSize({ width: 1280, height: 800 })
    // Desktop goes back to the original table: the list hides (with its
    // priority dropdowns) and the table shows. The card is re-anchored on
    // the table because the hidden list row can no longer find it.
    const desktopCard = page
      .locator('[data-slot="card"]')
      .filter({ has: page.getByRole("table") })
    await expect(
      desktopCard.locator('[data-slot="card-title"] > span').first()
    ).toBeVisible()
    await expect(fab).toBeHidden()
    await expect(page.getByRole("table")).toBeVisible()
    await expect(item).toBeHidden()
  })

  test("the add label waits for the list end and aligns with the CTA", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.setViewportSize({ width: 390, height: 300 })
    await page.goto(PROJECT_URL)

    const label = page.locator('[data-slot="add-task-label"]')
    const fab = page.locator('button.fixed[aria-label="Agregar Tarea"]')

    // With a short viewport the list overflows: the label sits at the end
    // of the list, below the fold until the user scrolls down.
    await expect(label).not.toBeInViewport()

    await page.evaluate(() =>
      window.scrollTo(0, document.body.scrollHeight)
    )
    await expect(label).toBeVisible()
    const labelBox = await label.boundingBox()
    const fabBox = await fab.boundingBox()
    expect(labelBox!.y + labelBox!.height).toBeLessThanOrEqual(300)
    expect(
      Math.abs(
        labelBox!.y +
          labelBox!.height / 2 -
          (fabBox!.y + fabBox!.height / 2)
      )
    ).toBeLessThan(6)
    // The label is green like the CTA and sits just left of it.
    expect(
      await label.evaluate((el) => getComputedStyle(el).color)
    ).toBe(
      await fab.evaluate((el) => getComputedStyle(el).backgroundColor)
    )
    expect(labelBox!.x + labelBox!.width).toBeLessThan(fabBox!.x)

    // The label opens the same new-task dialog as the round button.
    await label.click()
    await expect(
      page.getByRole("dialog", { name: "Agregar Tarea" })
    ).toBeVisible()
  })

  test("the empty view hides the floating CTA and puts its add button at the top", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(EMPTY_PROJECT_URL)

    await expect(
      page.locator('button.fixed[aria-label="Agregar Tarea"]')
    ).toHaveCount(0)
    await expect(
      page.locator('[data-slot="add-task-label"]')
    ).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Abiertas" })
    ).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Archivadas" })
    ).toHaveCount(0)

    const empty = page.locator('[data-slot="tasks-empty"]')
    const button = empty.getByRole("button", { name: "Agregar Tarea" })
    await expect(button).toBeVisible()
    const box = await button.boundingBox()
    const emptyBox = await empty.boundingBox()
    expect(
      Math.abs(box!.x + box!.width / 2 - page.viewportSize()!.width / 2)
    ).toBeLessThan(2)
    expect(box!.y).toBeLessThan(emptyBox!.y + 80)
    const cardBox = await page
      .locator('[data-slot="card"]')
      .boundingBox()
    expect(cardBox!.y + cardBox!.height).toBeGreaterThanOrEqual(
      page.viewportSize()!.height - 1
    )

    await button.click()
    await expect(
      page.getByRole("dialog", { name: "Agregar Tarea" })
    ).toBeVisible()
  })

  test("the archived view has no add controls", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    // A project with tasks but no archived ones, so the filter is available.
    await page.goto(
      "/app/proyectos/10000000-0000-4000-8000-000000000007"
    )
    await page.getByRole("button", { name: "Archivadas" }).click()

    await expect(
      page.getByText("Aún no hay tareas archivadas")
    ).toBeVisible()
    await expect(
      page.locator('button.fixed[aria-label="Agregar Tarea"]')
    ).toHaveCount(0)
    await expect(
      page.locator('[data-slot="add-task-label"]')
    ).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Agregar Tarea" })
    ).toHaveCount(0)
  })

  test("the empty state fills the card and offers an add task button", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(EMPTY_PROJECT_URL)

    const empty = page.locator('[data-slot="tasks-empty"]')
    await expect(empty).toBeVisible()
    const emptyBox = await empty.boundingBox()
    const cardBox = await page
      .locator('[data-slot="card"]')
      .boundingBox()
    expect(emptyBox!.y + emptyBox!.height).toBeGreaterThan(
      cardBox!.y + cardBox!.height - 40
    )

    const message = empty.locator("p")
    const button = empty.getByRole("button", { name: "Agregar Tarea" })
    await expect(button).toBeVisible()
    const messageBox = await message.boundingBox()
    const buttonBox = await button.boundingBox()
    expect(buttonBox!.y).toBeGreaterThan(
      messageBox!.y + messageBox!.height
    )

    await button.click()
    await expect(
      page.getByRole("dialog", { name: "Agregar Tarea" })
    ).toBeVisible()
  })

  test("selecting a task navigates to its route and opens its detail", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const detail = await selectTask(page, SEEDED_TASK)

    await expect(page).toHaveURL(SEEDED_TASK_URL)
    await expect(detail).toContainText(SEEDED_TASK)
  })

  test("closing the detail returns to the project root", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const detail = await selectTask(page, SEEDED_TASK)
    await expect(page).toHaveURL(SEEDED_TASK_URL)

    await closeTaskDetail(page, detail)

    await expect(page).toHaveURL(PROJECT_URL)
    await expect(taskItem(page, SEEDED_TASK)).toBeVisible()
  })

  test("a deep link opens the detail of that task over the index", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(SEEDED_TASK_URL)

    const detail = page.getByRole("dialog", {
      name: SEEDED_TASK,
      exact: true,
    })
    await expect(detail).toBeVisible()
    await expect(detail).toContainText(SEEDED_TASK)
    await expect(page).toHaveURL(SEEDED_TASK_URL)
    // The index mounts behind the panel on a hard load too. It is inert
    // while the modal sheet is open, so read it with a CSS locator; the
    // tasks tab keeps its highlight on the nested route (prefix match).
    await expect(page.locator('[data-slot="card"]')).toHaveCount(1)
    await expect(page.locator('nav a[aria-current="page"]')).toHaveText(
      /Tareas/
    )
  })

  test("reloading the task route keeps the detail open", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(SEEDED_TASK_URL)
    await expect(
      page.getByRole("dialog", { name: SEEDED_TASK, exact: true })
    ).toBeVisible()

    await page.reload()

    await expect(page).toHaveURL(SEEDED_TASK_URL)
    const detail = page.getByRole("dialog", {
      name: SEEDED_TASK,
      exact: true,
    })
    await expect(detail).toBeVisible()
    await expect(detail).toContainText(SEEDED_TASK)
  })

  test("browser back returns to the list and forward reopens the detail", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const detail = await selectTask(page, SEEDED_TASK)
    await expect(page).toHaveURL(SEEDED_TASK_URL)

    await page.goBack()
    await expect(page).toHaveURL(PROJECT_URL)
    await expect(detail).toHaveCount(0)
    await expect(taskItem(page, SEEDED_TASK)).toBeVisible()

    await page.goForward()
    await expect(page).toHaveURL(SEEDED_TASK_URL)
    await expect(detail).toBeVisible()
  })

  test("an unknown task id redirects to the project root", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(`${PROJECT_URL}/tasks/not-a-real-id`)

    // The redirect is a replace: the dead URL never stays in history, and
    // the list is still there — an id that resolves to nothing is a
    // redirect, not a crash.
    await expect(page).toHaveURL(PROJECT_URL)
    await expect(taskItem(page, SEEDED_TASK)).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })
})

test.describe("the task detail", () => {
  test("lists the assignments of the task by email", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const detail = await selectTask(page, SEEDED_TASK)
    const assignment = assignmentItem(detail, SEEDED_ASSIGNEE)

    await expect(assignment).toBeVisible()
    await expect(assignment).toContainText(SEEDED_ASSIGNEE)
    await expect(assignment).toContainText("E2E Collaborator")
  })

  test("a manager changes an assignment status and sees the new badge", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("status")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createTask(page, name)

    const detail = await selectTask(page, name)
    const assignment = assignmentItem(detail, MANAGER_EMAIL)
    await expect(assignment.getByRole("combobox")).toHaveCount(1)

    await assignment.getByRole("combobox").click()
    await page.getByRole("option", { name: "En progreso" }).click()
    await assignment.getByRole("button", { name: "Guardar" }).click()

    await expect(assignment.getByRole("combobox")).toContainText(
      "En progreso"
    )
  })

  test("a manager edits the cost and the comment, and both survive a reload", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("cost")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createTask(page, name)

    const detail = await selectTask(page, name)
    const assignment = assignmentItem(detail, MANAGER_EMAIL)
    const cost = assignment.getByRole("textbox", { name: "Costo" })
    const comment = assignment.getByRole("textbox", {
      name: "Comentarios",
    })
    await expect(cost).toHaveValue("$100")

    await cost.fill("150")
    await comment.fill("Delivered early")
    await assignment.getByRole("button", { name: "Guardar" }).click()
    await expect(
      page.getByText("Comentario actualizado").first()
    ).toBeVisible()

    // The saved values come from the server, not from the optimistic row:
    // the route survives the reload, so the detail reopens on its own and
    // reads them back.
    await page.reload()
    await expect(page).toHaveURL(TASK_ROUTE)
    const reloaded = assignmentItem(
      page.getByRole("dialog", { name, exact: true }),
      MANAGER_EMAIL
    )
    await expect(
      reloaded.getByRole("textbox", { name: "Costo" })
    ).toHaveValue("$150")
    await expect(
      reloaded.getByRole("textbox", { name: "Comentarios" })
    ).toHaveValue("Delivered early")
  })

  test("editing a closed assignment keeps the row and settles the save", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("closed edit")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createTask(page, name)

    const detail = await selectTask(page, name)
    const assignment = assignmentItem(detail, MANAGER_EMAIL)
    await assignment.getByRole("combobox").click()
    await page.getByRole("option", { name: "Completado" }).click()
    await assignment.getByRole("button", { name: "Guardar" }).click()
    await expect(assignment).toContainText("Completado")
    await expect(assignment.getByRole("combobox")).toHaveCount(0)

    // A pending toast can intercept the edit form's Save click.
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)
    await openAssignmentActions(assignment)
    await page.getByRole("menuitem", { name: "Editar" }).click()
    await expect(page.getByRole("menuitem", { name: "Editar" })).toHaveCount(0)
    await assignment.getByRole("textbox", { name: "Costo" }).fill("250")
    // A toast may be crossing the button under full-suite load.
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)
    await assignment.getByRole("button", { name: "Guardar" }).click()

    await expect(assignment).toBeVisible()
    await expect(assignment).toContainText("$250")
    await expect(
      assignment.getByRole("button", { name: "Guardar" })
    ).toHaveCount(0)
  })

  test("editing a closed occurrence of a repeating task updates the row", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("repeat closed edit")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createRepeatingTask(page, name)

    const detail = await selectTask(page, name)
    const person = assignmentItem(detail, MANAGER_EMAIL)
    await person.getByRole("combobox").click()
    await page.getByRole("option", { name: "Completado" }).click()
    await person.getByRole("button", { name: "Guardar" }).click()
    const closed = person.filter({ hasText: "Completado" })
    await expect(closed).toHaveCount(1)

    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)
    await openAssignmentActions(closed)
    await page.getByRole("menuitem", { name: "Editar" }).click()
    await expect(page.getByRole("menuitem", { name: "Editar" })).toHaveCount(0)
    await closed.getByRole("textbox", { name: "Costo" }).fill("250")
    await closed.getByRole("button", { name: "Guardar" }).click()

    await expect(closed).toBeVisible()
    await expect(closed).toContainText("$250")
    await expect(
      closed.getByRole("button", { name: "Guardar" })
    ).toHaveCount(0)
  })

  test("a terminal assignment shows a badge and a reopen control, never a select", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("terminal")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createTask(page, name)

    const detail = await selectTask(page, name)
    const assignment = assignmentItem(detail, MANAGER_EMAIL)

    await assignment.getByRole("combobox").click()
    await page.getByRole("option", { name: "Completado" }).click()
    await assignment.getByRole("button", { name: "Guardar" }).click()

    // A closed row is history: a badge and an explicit reopen, never a
    // status select.
    await expect(assignment).toContainText("Completado")
    await expect(assignment.getByRole("combobox")).toHaveCount(0)
    await openAssignmentActions(assignment)
    await expect(
      page.getByRole("menuitem", { name: "Reabrir" })
    ).toBeVisible()
  })

  test("a repeating task's detail lists open and closed occurrences together", async ({
    page,
    signInAs,
  }) => {
    // 11 closes (each a status write + successor spawn): the shared dev
    // server compiles routes on demand, so give the whole flow room.
    test.setTimeout(180_000)
    const name = taskName("repeat history")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createRepeatingTask(page, name)

    const detail = await selectTask(page, name)
    const person = assignmentItem(detail, MANAGER_EMAIL)
    await expect(person).toHaveCount(1)
    const open = person.filter({ has: page.getByRole("combobox") })
    await expect(open).toHaveCount(1)

    // Close 11 occurrences through the detail. Every close spawns the
    // next day's successor; the detail filters closed occurrences for
    // repeating tasks, so the person count stays at 1. Pinning the dip
    // to 0 (optimistic close) and the return to 1 (successor spawned)
    // proves each server close.
    for (let i = 0; i < 11; i++) {
      // A just-spawned successor can briefly overlap the row being closed.
      const current = open.first()
      await current.evaluate((el) =>
        el.scrollIntoView({ block: "center" })
      )
      await current.getByRole("combobox").click()
      await page.getByRole("option", { name: "Completado" }).click()
      await current.getByRole("button", { name: "Guardar" }).click()
      await expect(open).toHaveCount(0)
      await expect(open).toHaveCount(1, { timeout: 20_000 })
    }

    // The detail loads the newest 20 assignments in one page, so all 11
    // closed rows and the open successor fit without a "Cargar más".
    await expect(
      detail.getByRole("button", { name: "Cargar más" })
    ).toHaveCount(0, { timeout: 20_000 })

    // Closed rows sit below the open one and carry a terminal badge.
    const closedItems = detail.getByRole("listitem").filter({
      has: page.getByText("Completado"),
    })
    await expect(closedItems).toHaveCount(11, { timeout: 10_000 })
    await expect(person).toHaveCount(12, { timeout: 10_000 })
  })
})

test.describe("the detail on a phone", () => {
  test("slides up from the bottom and leaves the list behind it", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const detail = await selectTask(page, SEEDED_TASK)
    const box = await detail.boundingBox()
    expect(box).not.toBeNull()
    // A bottom sheet: its bottom edge is pinned to the viewport and it
    // never grows wider or taller than the screen.
    expect(box!.y).toBeGreaterThan(0)
    expect(box!.y + box!.height).toBeGreaterThanOrEqual(840)
    expect(box!.width).toBeLessThanOrEqual(390)

    // The panel closes with Escape: the shared sheet's close button carries a
    // hard-coded English label, which no localized spec should depend on.
    await closeTaskDetail(page, detail)
    await expect(page).toHaveURL(PROJECT_URL)
    await expect(taskItem(page, SEEDED_TASK)).toBeVisible()
  })

  test("locks the page scroll while the sheet is open", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const scrollLocked = () =>
      page.evaluate(() => {
        const html = getComputedStyle(
          document.documentElement
        ).overflowY
        const body = getComputedStyle(document.body).overflowY
        return html === "hidden" || body === "hidden"
      })
    const scrollbarHidden = () =>
      page.evaluate(
        () =>
          getComputedStyle(document.documentElement).scrollbarWidth ===
          "none"
      )
    await expect.poll(scrollLocked).toBe(false)
    await expect.poll(scrollbarHidden).toBe(false)

    const detail = await selectTask(page, SEEDED_TASK)
    await expect.poll(scrollLocked).toBe(true)
    await expect.poll(scrollbarHidden).toBe(true)

    await closeTaskDetail(page, detail)
    await expect.poll(scrollLocked).toBe(false)
    await expect.poll(scrollbarHidden).toBe(false)
  })
})

test.describe("the route under a changing list", () => {
  test("resizing to desktop keeps the route and swaps to a right panel", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    const detail = await selectTask(page, SEEDED_TASK)
    await expect(detail).toHaveAttribute("data-side", "bottom")

    await page.setViewportSize({ width: 1280, height: 800 })

    // The route is the selection: a viewport change never clears it. The
    // same detail becomes a right-side panel over the desktop table.
    await expect(page).toHaveURL(SEEDED_TASK_URL)
    await expect(detail).toBeVisible()
    await expect(detail).toHaveAttribute("data-side", "right")
    const box = await detail.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThan(1280 / 2)
    // The desktop index stays mounted behind the panel, showing the active
    // filter view's table (an empty view mounts none).
    expect(await page.locator("table").count()).toBeGreaterThanOrEqual(
      1
    )
  })

  test("switching the visibility filter keeps the detail open", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    const detail = await selectTask(page, SEEDED_TASK)

    // The sheet is modal, so the filter behind it cannot be clicked: the
    // click is dispatched on the DOM node instead.
    await clickButtonBehindSheet(page, "Archivadas")
    expect(await filterPressed(page, "Archivadas")).toBe("true")

    // The detail reads the store, not the filtered list: it stays open.
    await expect(detail).toBeVisible()
    await expect(page).toHaveURL(SEEDED_TASK_URL)
  })

  test("archiving the selected task keeps the detail open", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("archive")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createTask(page, name)

    await selectTask(page, name)
    await clickTaskActionBehindSheet(page, name, "Archivar")

    const confirm = page.getByRole("dialog", {
      name: "¿Archivar tarea?",
    })
    await expect(confirm).toBeVisible()
    await confirm
      .getByRole("button", { name: "Marcar como finalizada" })
      .click()
    await expect(confirm).toBeHidden()

    // The task left the Open list, but its detail is still there.
    await expect(
      page.getByRole("dialog", { name, exact: true })
    ).toBeVisible()
    await expect(page).toHaveURL(TASK_ROUTE)
  })

  test("deleting the selected task closes the detail and redirects to the root", async ({
    page,
    signInAs,
  }) => {
    test.setTimeout(120_000)
    const name = taskName("delete")
    await signInAs("user1")
    await page.goto(PROJECT_URL)
    await createTask(page, name)

    await selectTask(page, name)
    await clickTaskActionBehindSheet(page, name, "Eliminar")

    const confirm = page.getByRole("dialog", { name: "Eliminar" })
    await expect(confirm).toBeVisible()
    await confirm
      .getByRole("button", { name: "Eliminar", exact: true })
      .click()

    // The task is gone, so the route redirects to the project root with
    // replace: no orphan panel, no dead URL left behind.
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(page).toHaveURL(PROJECT_URL)
  })

  test("an action of a list row does not open the task", async ({
    page,
    signInAs,
  }) => {
    await signInAs("user1")
    await page.goto(PROJECT_URL)

    // The action sits outside the link, so it must not navigate. On a
    // phone the actions live in a menu whose trigger is labelled
    // "Acciones para <task name>" — the exact match on the name keeps the
    // two apart.
    await taskItem(page, SEEDED_TASK)
      .getByRole("button", { name: `Acciones para ${SEEDED_TASK}` })
      .click()
    await page
      .getByRole("menuitem", { name: "Editar", exact: true })
      .click()

    const wizard = page.getByRole("dialog", { name: "Editar Tarea" })
    await expect(wizard).toBeVisible()
    await expect(page).toHaveURL(PROJECT_URL)
    await expect(
      page.getByRole("dialog", { name: SEEDED_TASK, exact: true })
    ).toHaveCount(0)

    await wizard.getByRole("button", { name: "Cancelar" }).click()
    await expect(wizard).toBeHidden()
  })
})
