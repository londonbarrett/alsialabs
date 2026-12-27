// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  pathname: "/app/proyectos/p1/gastos/t1",
  push: vi.fn(),
  replace: vi.fn(),
  opens: [] as boolean[],
}))

vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useRouter: () => ({ push: state.push, replace: state.replace }),
}))
vi.mock("@/stores/project-context/use-project-context-state", () => ({
  useProjectContextState: () => ({ projectId: "p1" }),
}))
vi.mock("@/stores/project-tasks/use-project-tasks-state", () => ({
  useProjectTasksState: () => ({ tasks: [{ id: "t1" }] }),
}))
vi.mock("./expense-assignments-panel", () => ({
  ExpenseAssignmentsPanel: ({ open }: { open: boolean }) => {
    state.opens.push(open)
    return <div data-testid="expense-panel" data-open={String(open)} />
  },
}))

import { ExpenseAssignmentsRoute } from "./expense-assignments-route"

describe("ExpenseAssignmentsRoute", () => {
  beforeEach(() => {
    state.pathname = "/app/proyectos/p1/gastos/t1"
    state.opens = []
    vi.clearAllMocks()
  })

  it("mounts closed then opens so the entrance animation runs, and stays mounted on close", async () => {
    const assignmentPagePromise = Promise.resolve({
      assignments: [],
      nextCursor: null,
    }) as never

    const { rerender } = render(
      <ExpenseAssignmentsRoute
        taskId="t1"
        assignmentPagePromise={assignmentPagePromise}
      />
    )

    expect(state.opens.slice(0, 1)).toEqual([false])
    await waitFor(() =>
      expect(
        screen.getByTestId("expense-panel").getAttribute("data-open")
      ).toBe("true")
    )
    expect(state.opens.slice(0, 2)).toEqual([false, true])

    state.pathname = "/app/proyectos/p1/gastos"
    rerender(
      <ExpenseAssignmentsRoute
        taskId="t1"
        assignmentPagePromise={assignmentPagePromise}
      />
    )

    await waitFor(() =>
      expect(
        screen.getByTestId("expense-panel").getAttribute("data-open")
      ).toBe("false")
    )
  })
})
