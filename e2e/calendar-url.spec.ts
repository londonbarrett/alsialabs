import { test, expect } from "./fixtures"

const CALENDAR = "/app/calendario"

const sameHref = (expected: string | null) => (url: URL): boolean =>
  `${url.pathname}${url.search}` === expected

test("calendar view and period are URL state and every toolbar control is a link", async ({
  page,
  signInAs,
}) => {
  await signInAs("super")
  await page.goto(CALENDAR)
  await expect(page.getByRole("heading", { name: "Calendario" })).toBeVisible()

  const today = page.getByRole("link", { name: "Hoy" })
  const prev = page.getByRole("link", { name: "Previous" })
  const next = page.getByRole("link", { name: "Next" })
  const month = page.getByRole("link", { name: "Mes" })
  const week = page.getByRole("link", { name: "Semana" })
  const day = page.getByRole("link", { name: "Día" })

  for (const link of [today, prev, next, month, week, day]) {
    await expect(link).toBeVisible()
  }
  await expect(
    page.locator('[role="group"][aria-label="View"] button')
  ).toHaveCount(0)
  await expect(month).toHaveAttribute("aria-current", "page")

  const todayHref = await today.getAttribute("href")
  expect(todayHref).toMatch(
    /^\/app\/calendario\?view=month&from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/
  )
  await expect(month).toHaveAttribute("href", todayHref!)

  // Month navigation links carry the exact from/to keys used for fetching.
  const nextHref = await next.getAttribute("href")
  expect(nextHref).not.toBe(todayHref)
  await next.click()
  await expect(page).toHaveURL(sameHref(nextHref))

  await prev.click()
  await expect(page).toHaveURL(sameHref(todayHref))

  // Switching view keeps the anchor date and changes the view param.
  const weekHref = await week.getAttribute("href")
  await week.click()
  await expect(page).toHaveURL(sameHref(weekHref))
  await expect(week).toHaveAttribute("aria-current", "page")

  // Browser Back restores the previous month period.
  await page.goBack()
  await expect(page).toHaveURL(sameHref(todayHref))
  await expect(month).toHaveAttribute("aria-current", "page")

  // A deep link to a day view restores it directly, including after reload.
  const dayHref = await day.getAttribute("href")
  await page.goto(dayHref!)
  await expect(page).toHaveURL(sameHref(dayHref))
  await expect(day).toHaveAttribute("aria-current", "page")
  await page.reload()
  await expect(page).toHaveURL(sameHref(dayHref))
  await expect(day).toHaveAttribute("aria-current", "page")
})
