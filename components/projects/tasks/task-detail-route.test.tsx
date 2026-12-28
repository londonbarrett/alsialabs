// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  pathname: "/app/proyectos/p1/tasks/t1",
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
vi.mock("@/stores/project-tasks/use-project-tasks-actions", () => ({
  useProjectTasksActions: () => ({ updateAssignmentStatus: vi.fn() }),
}))
vi.mock("./task-detail-panel", () => ({
  TaskDetailPanel: ({ open }: { open: boolean }) => {
    state.opens.push(open)
    return <div data-testid="detail-panel" data-open={String(open)} />
  },
}))

import { TaskDetailRoute } from "./task-detail-route"

describe("TaskDetailRoute", () => {
  beforeEach(() => {
    state.pathname = "/app/proyectos/p1/tasks/t1"
    state.opens = []
    vi.clearAllMocks()
  })

  it("mounts closed then opens so the entrance animation runs, and stays mounted on close", async () => {
    const assignmentPagePromise = Promise.resolve({
      assignments: [],
      nextCursor: null,
    }) as never

    const { rerender } = render(
      <TaskDetailRoute
        taskId="t1"
        assignmentPagePromise={assignmentPagePromise}
      />
    )

    // Base UI skips `data-starting-style` when a Dialog mounts already open.
    expect(state.opens.slice(0, 1)).toEqual([false])
    await waitFor(() =>
      expect(screen.getByTestId("detail-panel").getAttribute("data-open")).toBe(
        "true"
      )
    )
    expect(state.opens.slice(0, 2)).toEqual([false, true])

    state.pathname = "/app/proyectos/p1"
    rerender(
      <TaskDetailRoute
        taskId="t1"
        assignmentPagePromise={assignmentPagePromise}
      />
    )

    // The panel stays mounted so the sheet can play its exit animation.
    await waitFor(() =>
      expect(screen.getByTestId("detail-panel").getAttribute("data-open")).toBe(
        "false"
      )
    )
  })
})
