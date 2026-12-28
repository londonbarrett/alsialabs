import { eq } from "drizzle-orm"
import { db } from "@/lib/drizzle/client"
import {
  categoryTable,
  projectsTable,
  taskAssigneesTable,
  tasksTable,
  usersTable,
} from "@/lib/drizzle/schema"
import { calendarUrlHref, calendarUrlState } from "@/lib/calendar/util/url"
import { toDateKey } from "@/lib/util/schedule"
import { test, expect } from "./fixtures"

const PROJECT_ID = crypto.randomUUID()
const TASK_ID = crypto.randomUUID()
const DAY_MS = 86_400_000

// Unique per beforeAll run: a retry on another worker can otherwise leave two
// projects with the same task name alive at once.
let taskName = ""
let monthUrl = ""
let expectedInMonth: number[] = []
let nextMonthUrl = ""

function keyDayDiff(fromKey: string, toKey: string): number {
  return Math.round(
    (Date.UTC(...(toKey.split("-").map(Number) as [number, number, number])) -
      Date.UTC(
        ...(fromKey.split("-").map(Number) as [number, number, number])
      )) /
      DAY_MS
  )
}

test.beforeAll(async () => {
  const [superUser] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, "super@test.local"))
    .limit(1)
  const [category] = await db
    .select({ id: categoryTable.id })
    .from(categoryTable)
    .limit(1)
  if (!superUser || !category) throw new Error("E2E seed not ready")

  taskName = `E2E projected daily ${Date.now()}`
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startKey = toDateKey(start)
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  // Two months ahead: far beyond the single occurrence window any assignment
  // row would cover, so every chip on the calendar must be projected.
  const target = new Date(now.getFullYear(), now.getMonth() + 2, 1)
  const following = new Date(now.getFullYear(), now.getMonth() + 3, 1)
  // e2e browser locale is es-ES (Monday-start week).
  monthUrl = calendarUrlHref(calendarUrlState("month", target, 1))
  nextMonthUrl = calendarUrlHref(calendarUrlState("month", following, 1))

  const params = new URL(monthUrl, "http://localhost").searchParams
  const fromKey = params.get("from")!
  const toKey = params.get("to")!
  const span = keyDayDiff(fromKey, toKey)
  // Daily schedule with interval 2 anchored on startKey: parity is preserved
  // across months, so the expected dates come from the schedule, not the range.
  const offset = keyDayDiff(startKey, fromKey)
  expectedInMonth = Array.from({ length: span + 1 }, (_, i) => i).filter(
    (i) => (offset + i) % 2 === 0
  )

  await db.insert(projectsTable).values({
    id: PROJECT_ID,
    primaryOwnerId: superUser.id,
    categoryId: category.id,
    name: "E2E Calendar Projection",
    startDate: startKey,
    country: "US",
    timeZone,
  })
  await db.insert(tasksTable).values({
    id: TASK_ID,
    projectId: PROJECT_ID,
    name: taskName,
    recurrence: "daily",
    interval: 2,
    startDate: start,
    endDate: null, // open-ended schedule
  })
  await db.insert(taskAssigneesTable).values({
    taskId: TASK_ID,
    userId: superUser.id,
  })
  // Deliberately no task_assignment row: all calendar chips are projected.
})

test.afterAll(async () => {
  await db.delete(projectsTable).where(eq(projectsTable.id, PROJECT_ID))
})

test("projects open-ended repeating occurrences onto a future month", async ({
  page,
  signInAs,
}) => {
  await signInAs("super")
  await page.goto(monthUrl)

  const chips = page.getByRole("button", { name: taskName })
  await expect(chips).toHaveCount(expectedInMonth.length)
  expect(expectedInMonth.length).toBeGreaterThan(0)
})

test("projected occurrences render before the assignments response arrives", async ({
  page,
  signInAs,
}) => {
  await signInAs("super")
  await page.route("**/app/calendario**", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 8_000))
    }
    await route.continue()
  })

  await page.goto(nextMonthUrl)
  // Assignments are still pending (spinner visible), yet projected chips show.
  await expect(page.locator("main .animate-spin")).toBeVisible({
    timeout: 10_000,
  })
  await expect(
    page.getByRole("button", { name: taskName }).first()
  ).toBeVisible()
})
