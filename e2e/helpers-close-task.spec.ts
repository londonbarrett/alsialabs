import { test, expect } from "./fixtures"
import { closeTaskDetail } from "./helpers/task-list"

const PROJECT_URL =
  "/app/proyectos/10000000-0000-4000-8000-000000000001"
const TASK_ID = "10000000-0000-4000-8000-000000000002"

test("closing a task detail survives a slow route navigation", async ({
  page,
  signInAs,
}) => {
  test.setTimeout(60_000)
  await signInAs("admin")
  await page.goto(`${PROJECT_URL}/tasks/${TASK_ID}`)
  const detail = page.getByRole("dialog", {
    name: "E2E plan the launch",
    exact: true,
  })
  await expect(detail).toBeVisible()

  // The sheet is controlled with `open` and only unmounts after Next updates
  // the pathname to the project root. Delay that RSC response past the old
  // 15s hidden assertion to prove the helper waits for the route first.
  await page.route(`${PROJECT_URL}*`, async (route) => {
    const request = route.request()
    if (
      request.method() === "GET" &&
      (request.headers()["rsc"] === "1" ||
        request.resourceType() === "document")
    ) {
      await new Promise((resolve) => setTimeout(resolve, 16_000))
    }
    await route.continue()
  })

  await closeTaskDetail(page, detail)
  await expect(page).not.toHaveURL(/\/tasks\//)
  await expect(detail).toBeHidden()
})

test("task detail sheet plays its exit animation when closed", async ({
  page,
  signInAs,
}) => {
  await signInAs("admin")
  await page.goto(PROJECT_URL)
  await page.getByRole("row", { name: /E2E plan the launch/ })
    .getByText("E2E plan the launch", { exact: true })
    .click()
  const detail = page.getByRole("dialog", {
    name: "E2E plan the launch",
    exact: true,
  })
  await expect(detail).toBeVisible()

  // Base UI marks the exiting popup with `data-ending-style` for its 200ms
  // transition. An abrupt unmount on route change would never set it.
  const exitAnimation = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const popup = document.querySelector('[data-slot="sheet-content"]')
        if (!popup) return resolve(false)
        const observer = new MutationObserver(() => {
          if (popup.hasAttribute("data-ending-style")) {
            observer.disconnect()
            resolve(true)
          }
        })
        observer.observe(popup, {
          attributes: true,
          attributeFilter: ["data-ending-style"],
        })
        setTimeout(() => {
          observer.disconnect()
          resolve(false)
        }, 10_000)
      })
  )

  await detail.getByRole("button", { name: "Close" }).click()

  expect(await exitAnimation).toBe(true)
  await expect(page).not.toHaveURL(/\/tasks\//)
})

test("task detail sheet plays its entrance animation when opened", async ({
  page,
  signInAs,
}) => {
  await signInAs("admin")
  await page.goto(PROJECT_URL)
  await page.getByRole("row", { name: /E2E plan the launch/ })
    .getByText("E2E plan the launch", { exact: true })
    .waitFor()

  // Base UI sets `data-starting-style` on the popup for its 200ms enter
  // transition only when the Dialog transitions from closed to open.
  const enterAnimation = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const check = (root: Node): boolean => {
          if (
            root instanceof HTMLElement &&
            root.hasAttribute("data-starting-style")
          ) {
            return true
          }
          if (!(root instanceof Element || root instanceof Document)) {
            return false
          }
          return Array.from(root.querySelectorAll("*")).some((el) =>
            el.hasAttribute("data-starting-style")
          )
        }
        if (check(document.body)) return resolve(true)
        const observer = new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            if (check(mutation.target)) {
              observer.disconnect()
              resolve(true)
              return
            }
            for (const node of mutation.addedNodes) {
              if (check(node)) {
                observer.disconnect()
                resolve(true)
                return
              }
            }
          }
        })
        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          attributeFilter: ["data-starting-style"],
        })
        setTimeout(() => {
          observer.disconnect()
          resolve(false)
        }, 10_000)
      })
  )

  await page
    .getByRole("row", { name: /E2E plan the launch/ })
    .getByText("E2E plan the launch", { exact: true })
    .click()

  expect(await enterAnimation).toBe(true)
  await expect(
    page.getByRole("dialog", { name: "E2E plan the launch", exact: true })
  ).toBeVisible()
})
