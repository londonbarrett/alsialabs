import { test, expect } from "./fixtures"

const CALENDAR = "/app/calendario"
const WEEK_URL =
  "/app/calendario?view=week&from=2026-12-20&to=2026-12-26"
const DAY_URL =
  "/app/calendario?view=day&from=2026-12-22&to=2026-12-22"

for (const [view, url] of [
  ["week", WEEK_URL],
  ["day", DAY_URL],
] as const) {
  test(`${view} view scrolls only the grid, never the whole page`, async ({
    page,
    signInAs,
  }) => {
    await signInAs("super")
    await page.goto(url)
    const gridScroller = page.locator(
      '[data-slot="calendar-grid-scroll"]'
    )
    await expect(gridScroller).toBeVisible()

    const metrics = await page.evaluate(() => {
      const doc = document.scrollingElement
      const gridScroller = document.querySelector(
        '[data-slot="calendar-grid-scroll"]'
      )
      return {
        docScrollHeight: doc?.scrollHeight ?? 0,
        docClientHeight: doc?.clientHeight ?? 0,
        gridScrollHeight: gridScroller?.scrollHeight ?? 0,
        gridClientHeight: gridScroller?.clientHeight ?? 0,
      }
    })

    // No whole-page scrollbar; the 24-hour grid scrolls inside its own lane.
    expect(metrics.docScrollHeight).toBeLessThanOrEqual(
      metrics.docClientHeight
    )
    expect(metrics.gridScrollHeight).toBeGreaterThan(
      metrics.gridClientHeight
    )
  })
}

test("month view never scrolls the whole page", async ({
  page,
  signInAs,
}) => {
  await signInAs("super")
  await page.goto(CALENDAR)
  await expect(
    page.getByRole("heading", { name: "Calendario" })
  ).toBeVisible()

  const doc = await page.evaluate(() => ({
    scrollHeight: document.scrollingElement?.scrollHeight ?? 0,
    clientHeight: document.scrollingElement?.clientHeight ?? 0,
  }))
  expect(doc.scrollHeight).toBeLessThanOrEqual(doc.clientHeight)
})
