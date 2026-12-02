import { test, expect } from "./fixtures"

test("the mobile task list fits a 360px viewport without clipping", async ({
  page,
  signInAs,
}) => {
  await signInAs("user1")
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto("/app/proyectos/10000000-0000-4000-8000-000000000001")

  const dims = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    docScrollWidth: document.documentElement.scrollWidth,
  }))
  expect(dims.docScrollWidth).toBeLessThanOrEqual(dims.innerWidth)

  const fab = page.locator('button.fixed[aria-label="Agregar Tarea"]')
  const fabBox = await fab.boundingBox()
  expect(fabBox).not.toBeNull()
  expect(fabBox!.x + fabBox!.width).toBeLessThanOrEqual(dims.innerWidth)
})
