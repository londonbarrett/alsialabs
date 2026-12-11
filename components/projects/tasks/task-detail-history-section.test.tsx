// @vitest-environment jsdom
import type {
  TaskAssignmentDTO,
  TaskWithAssignmentsDTO,
} from "@/actions/tasks/schemas"
import {
  DETAIL_PAGE_SIZE,
  TaskWithAssignmentsSchema,
} from "@/actions/tasks/schemas"
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ loadAssignmentHistory: vi.fn() }))

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}))

vi.mock("@/stores/project-context/use-project-context-state", () => ({
  useProjectContextState: () => ({ projectId: "project-1" }),
}))

vi.mock("@/stores/project-tasks/use-project-tasks-actions", () => ({
  useProjectTasksActions: () => ({
    loadAssignmentHistory: mocks.loadAssignmentHistory,
  }),
}))

vi.mock("@/components/ui/button", () => ({
  Button: ({
    children,
    ...props
  }: {
    children: React.ReactNode
    [key: string]: unknown
  }) => <button {...props}>{children}</button>,
}))
vi.mock("@/components/ui/spinner", () => ({ Spinner: () => null }))
vi.mock("./task-assignment-row", () => ({
  TaskAssignmentRow: ({
    assignment,
  }: {
    assignment: TaskAssignmentDTO
  }) => (
    <li data-id={assignment.id} data-status={assignment.status}>
      {assignment.startDate?.toISOString()}
    </li>
  ),
}))

import { TaskDetailHistorySection } from "./task-detail-history-section"

function makeAssignment(
  id: string,
  status: TaskAssignmentDTO["status"],
  day: number
): TaskAssignmentDTO {
  return {
    id,
    taskId: "task-1",
    userId: "user-1",
    userName: null,
    userEmail: null,
    userImage: null,
    status,
    comment: null,
    cost: "0",
    startDate: new Date(Date.UTC(2026, 10, day)),
    endDate: null,
    timeZone: "UTC",
    startTime: null,
  }
}

function makeTask(
  assignments: TaskAssignmentDTO[]
): TaskWithAssignmentsDTO {
  return TaskWithAssignmentsSchema.parse({
    id: "task-1",
    projectId: "project-1",
    name: "Detail task",
    description: "",
    priority: null,
    cost: "",
    startDate: null,
    endDate: null,
    recurrence: null,
    interval: 1,
    daysOfWeek: null,
    startTime: null,
    endTime: null,
    archived: false,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    assignments,
    assigneeIds: [],
    commentCount: 0,
    closedCount: assignments.filter((row) => row.status === "done")
      .length,
  })
}

describe("TaskDetailHistorySection", () => {
  beforeEach(() => {
    mocks.loadAssignmentHistory.mockReset().mockResolvedValue(null)
  })

  it("shows the newest 20 rows with open ones first, then closed by date", () => {
    const open = [
      makeAssignment("open-old", "todo", 2),
      makeAssignment("open-new", "in_progress", 9),
    ]
    const closed = Array.from({ length: 23 }, (_, i) =>
      makeAssignment(`closed-${i}`, "done", 1 + i)
    )
    const markup = renderToStaticMarkup(
      <TaskDetailHistorySection
        task={makeTask([...open, ...closed])}
        assignmentPage={{ assignments: [], hasMore: false }}
        historySignature="membership"
        onStatusChange={vi.fn()}
      />
    )

    const ids = [...markup.matchAll(/data-id="([^"]+)"/g)].map(
      (match) => match[1]
    )
    expect(ids).toHaveLength(DETAIL_PAGE_SIZE)
    expect(ids.slice(0, 2)).toEqual(["open-new", "open-old"])
    expect(ids[2]).toBe("closed-22")
    expect(markup).toContain("common.loadMore")
  })

  it("fetches the next page on the first Load more even with an already-loaded extra row", async () => {
    const seed = Array.from({ length: DETAIL_PAGE_SIZE }, (_, i) =>
      makeAssignment(`seed-${i}`, "done", i + 1)
    )
    const storeExtra = makeAssignment("store-extra", "todo", 40)
    const nextPage = Array.from({ length: 13 }, (_, i) =>
      makeAssignment(`next-${i}`, "done", 50 + i)
    )
    mocks.loadAssignmentHistory.mockResolvedValue({
      assignments: nextPage,
      hasMore: false,
    })

    const { container } = render(
      <TaskDetailHistorySection
        task={makeTask([storeExtra])}
        assignmentPage={{ assignments: seed, hasMore: true }}
        historySignature="paging"
        onStatusChange={vi.fn()}
      />
    )
    expect(container.querySelectorAll("[data-id]")).toHaveLength(
      DETAIL_PAGE_SIZE
    )

    fireEvent.click(
      screen.getByRole("button", { name: "common.loadMore" })
    )

    await waitFor(() =>
      expect(mocks.loadAssignmentHistory).toHaveBeenCalledWith(
        "project-1",
        "task-1",
        DETAIL_PAGE_SIZE,
        DETAIL_PAGE_SIZE,
        true
      )
    )
    await waitFor(() =>
      expect(container.querySelectorAll("[data-id]")).toHaveLength(
        DETAIL_PAGE_SIZE + 1 + nextPage.length
      )
    )
  })

  it("renders the server-seeded page without a client fetch on mount", () => {
    const seeded = [
      makeAssignment("seed-open", "todo", 5),
      makeAssignment("seed-closed", "done", 4),
    ]
    const { container } = render(
      <TaskDetailHistorySection
        task={makeTask([])}
        assignmentPage={{ assignments: seeded, hasMore: false }}
        historySignature="seeded"
        onStatusChange={vi.fn()}
      />
    )

    expect(mocks.loadAssignmentHistory).not.toHaveBeenCalled()
    expect(
      [...container.querySelectorAll("[data-id]")].map((el) =>
        el.getAttribute("data-id")
      )
    ).toEqual(["seed-open", "seed-closed"])
  })

  it("replaces a seeded open row with its committed terminal copy", () => {
    const seed = {
      assignments: [makeAssignment("a1", "todo", 5)],
      hasMore: false,
    }
    const props = (status: TaskAssignmentDTO["status"]) => ({
      task: makeTask([makeAssignment("a1", status, 5)]),
      assignmentPage: seed,
      historySignature: "same-membership",
      onStatusChange: vi.fn(),
    })
    const { container, rerender } = render(
      <TaskDetailHistorySection {...props("todo")} />
    )
    rerender(<TaskDetailHistorySection {...props("done")} />)

    const row = container.querySelector("[data-id]")
    expect(row?.getAttribute("data-status")).toBe("done")
  })

  it("lets optimistic store rows override and extend the server seed", () => {
    const seeded = [makeAssignment("a1", "todo", 5)]
    // The store holds the pending status change for a1 and a just-closed
    // occurrence that is not in the server page yet.
    const task = makeTask([
      makeAssignment("a1", "in_progress", 5),
      makeAssignment("fresh-close", "done", 6),
    ])
    const { container } = render(
      <TaskDetailHistorySection
        task={task}
        assignmentPage={{ assignments: seeded, hasMore: false }}
        historySignature="optimistic"
        onStatusChange={vi.fn()}
      />
    )

    const rows = [...container.querySelectorAll("[data-id]")].map(
      (el) => ({
        id: el.getAttribute("data-id"),
        status: el.getAttribute("data-status"),
      })
    )
    expect(rows).toEqual([
      { id: "a1", status: "in_progress" },
      { id: "fresh-close", status: "done" },
    ])
  })

  it("renders only terminal rows in spending mode", () => {
    const markup = renderToStaticMarkup(
      <TaskDetailHistorySection
        task={makeTask([
          makeAssignment("open", "todo", 9),
          makeAssignment("done-1", "done", 5),
          makeAssignment("done-2", "cancelled", 3),
        ])}
        assignmentPage={{ assignments: [], hasMore: false }}
        historySignature="spending"
        terminalOnly
        onStatusChange={vi.fn()}
      />
    )

    const ids = [...markup.matchAll(/data-id="([^"]+)"/g)].map(
      (m) => m[1]
    )
    expect(ids).toEqual(["done-1", "done-2"])
  })

  it("fetches the first page on mount when no server seed is supplied", async () => {
    mocks.loadAssignmentHistory.mockResolvedValue({
      assignments: [makeAssignment("fetched", "done", 4)],
      hasMore: false,
    })

    const { container } = render(
      <TaskDetailHistorySection
        task={makeTask([])}
        historySignature="no-seed"
        terminalOnly
        onStatusChange={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(
        [...container.querySelectorAll("[data-id]")].map((el) =>
          el.getAttribute("data-id")
        )
      ).toEqual(["fetched"])
    })
    expect(mocks.loadAssignmentHistory).toHaveBeenCalledWith(
      "project-1",
      "task-1",
      0,
      DETAIL_PAGE_SIZE,
      false
    )
  })
})
