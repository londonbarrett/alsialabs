// @vitest-environment jsdom
import type { TaskWithAssignmentsDTO } from "@/actions/tasks/schemas"
import { TaskWithAssignmentsSchema } from "@/actions/tasks/schemas"
import { render, screen } from "@testing-library/react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))

vi.mock("@/stores/project-context/use-project-context-state", () => ({
  useProjectContextState: () => ({
    project: { timeZone: "UTC" },
    members: [],
    isOwner: false,
    isAdmin: false,
  }),
}))

vi.mock("@/components/common/permissions-provider", () => ({
  useHasPermission: () => true,
}))

// Base UI's title needs a live dialog; a plain stand-in keeps this a static
// render while still exposing the slots and classes the list row uses.
vi.mock("@/components/ui/sheet", () => ({
  SheetHeader: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-slot="sheet-header" className={className}>
      {children}
    </div>
  ),
  SheetTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div data-slot="sheet-title" className={className}>
      {children}
    </div>
  ),
}))

vi.mock("@/components/common/money", () => ({
  Money: ({ value }: { value: number }) => <span>{value}</span>,
}))
vi.mock("@/components/common/task-comment-bubble", () => ({ TaskCommentBubble: () => null }))
vi.mock("./task-assignee-stack", () => ({ TaskAssigneeStack: () => null }))
vi.mock("./task-priority-select", () => ({ taskPriorityColors: {} }))
vi.mock("./task-assignment-list", () => ({ TaskAssignmentList: () => null }))

import { TaskDetailContent } from "./task-detail-content"

function makeTask(
  overrides: Partial<TaskWithAssignmentsDTO> = {}
): TaskWithAssignmentsDTO {
  return TaskWithAssignmentsSchema.parse({
    id: "task-1",
    projectId: "project-1",
    name: "Detail task",
    description: "",
    priority: "high",
    cost: "",
    startDate: null,
    endDate: new Date("2026-11-20T12:00:00Z"),
    recurrence: null,
    interval: 1,
    daysOfWeek: null,
    startTime: null,
    endTime: null,
    archived: false,
    createdAt: new Date("2026-11-01T00:00:00Z"),
    updatedAt: new Date("2026-11-01T00:00:00Z"),
    assignments: [],
    assigneeIds: [],
    commentCount: 0,
    closedCount: 0,
    ...overrides,
  })
}

describe("TaskDetailContent header", () => {
  it("uses the list row's summary and badge slots with no action menu", () => {
    const markup = renderToStaticMarkup(
      <TaskDetailContent
        task={makeTask()}
        assignmentPagePromise={Promise.resolve({
          assignments: [],
          hasMore: false,
        })}
        onStatusChange={vi.fn()}
      />
    )

    expect(markup).toContain('data-slot="task-summary-row"')
    expect(markup).toContain('data-slot="task-badge-row"')
    expect(markup).toContain("common.unassigned")
    expect(markup).toContain("common.priority")
    expect(markup).toContain("projects.tasks.priority.high")
    expect(markup).toContain("projects.tasks.assignments")
    const badgeRow = markup.match(/data-slot="task-badge-row" class="([^"]+)"/)?.[1]
    expect(badgeRow).not.toContain("md:hidden")
    // The list row's action menu is intentionally not part of the header.
    expect(markup).not.toContain("<button")
  })

  it("shows a spinner while the server assignment page is pending", () => {
    render(
      <TaskDetailContent
        task={makeTask()}
        assignmentPagePromise={new Promise(() => {})}
        onStatusChange={vi.fn()}
      />
    )

    expect(screen.getByRole("status")).toBeTruthy()
  })
})
