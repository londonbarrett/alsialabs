import { describe, expect, it } from "vitest"

import type {
  CalendarAssignmentDTO,
  CalendarTaskDTO,
} from "@/actions/calendar/schemas"
import {
  buildProjectedAssignments,
  mergeCalendarAssignments,
} from "./projected"

function makeTask(overrides: Partial<CalendarTaskDTO> = {}): CalendarTaskDTO {
  return {
    taskId: "t1",
    taskName: "Clean the studio",
    priority: null,
    recurrence: "weekly",
    interval: 1,
    daysOfWeek: ["monday"],
    // Monday 2026-01-05, all-day.
    startKey: "2026-01-05",
    endKey: null,
    startTime: null,
    endTime: null,
    archived: false,
    timeZone: "UTC",
    projectId: "p1",
    projectName: "Home",
    projectColor: "#3b82f6",
    projectOwnerName: "Owner",
    commentCount: 0,
    assignees: [{ userId: "user-1", userName: "Ana", userImage: null }],
    ...overrides,
  }
}

function makeAssignment(
  overrides: Partial<CalendarAssignmentDTO> = {}
): CalendarAssignmentDTO {
  return {
    assignmentId: "a1",
    taskId: "t1",
    taskName: "Clean the studio",
    status: "todo",
    priority: null,
    startDate: new Date("2026-01-05T00:00:00.000Z"),
    endDate: new Date("2026-01-05T00:00:00.000Z"),
    timeZone: "UTC",
    startTime: null,
    dateKey: "2026-01-05",
    projectId: "p1",
    projectName: "Home",
    projectColor: "#3b82f6",
    projectOwnerName: "Owner",
    userId: "user-1",
    userName: "Ana",
    userImage: null,
    comment: null,
    commentCount: 0,
    recurrence: "weekly",
    projected: false,
    ...overrides,
  }
}

const february = {
  from: new Date("2026-02-01T00:00:00.000Z"),
  to: new Date("2026-02-28T23:59:59.999Z"),
}
const beforeFebruary = new Date("2026-01-01T00:00:00.000Z")

describe("buildProjectedAssignments", () => {
  it("expands a weekly task with no due date across the requested month", () => {
    const projected = buildProjectedAssignments(
      [makeTask()],
      february.from,
      february.to,
      beforeFebruary
    )

    expect(projected.map((a) => a.dateKey)).toEqual([
      "2026-02-02",
      "2026-02-09",
      "2026-02-16",
      "2026-02-23",
    ])
    expect(projected[0]?.projected).toBe(true)
    expect(projected[0]?.status).toBe("todo")
    expect(projected[0]?.userId).toBe("user-1")
    expect(projected[0]?.userName).toBe("Ana")
  })

  it("stops at the task due date, inclusive of that day", () => {
    const projected = buildProjectedAssignments(
      [makeTask({ endKey: "2026-02-16" })],
      february.from,
      february.to,
      beforeFebruary
    )

    expect(projected.map((a) => a.dateKey)).toEqual([
      "2026-02-02",
      "2026-02-09",
      "2026-02-16",
    ])
  })

  it("keeps a daily interval anchored to the schedule start, not the range start", () => {
    const projected = buildProjectedAssignments(
      [
        makeTask({
          recurrence: "daily",
          interval: 2,
          daysOfWeek: [],
          startTime: "09:00",
          endTime: "11:00",
          startKey: "2026-01-01",
        }),
      ],
      new Date("2026-01-10T00:00:00.000Z"),
      new Date("2026-01-20T23:59:59.999Z"),
      new Date("2025-12-31T00:00:00.000Z")
    )

    // Every second day from Jan 1 lands on odd dates; a range-relative
    // calculation would wrongly produce Jan 10, 12, 14, ...
    expect(projected.map((a) => a.dateKey)).toEqual([
      "2026-01-11",
      "2026-01-13",
      "2026-01-15",
      "2026-01-17",
      "2026-01-19",
    ])
    expect(projected[0]?.startDate?.toISOString()).toBe(
      "2026-01-11T09:00:00.000Z"
    )
    expect(projected[0]?.endDate?.toISOString()).toBe(
      "2026-01-11T11:00:00.000Z"
    )
  })

  it("only projects occurrences on or after today in the project zone", () => {
    const projected = buildProjectedAssignments(
      [makeTask()],
      new Date("2026-01-01T00:00:00.000Z"),
      new Date("2026-01-31T23:59:59.999Z"),
      new Date("2026-01-14T12:00:00.000Z")
    )

    expect(projected.map((a) => a.dateKey)).toEqual([
      "2026-01-19",
      "2026-01-26",
    ])
  })

  it("uses the start weekday weekly when no days are selected", () => {
    const projected = buildProjectedAssignments(
      [
        makeTask({
          daysOfWeek: [],
          // Wednesday 2026-01-07
          startKey: "2026-01-07",
        }),
      ],
      new Date("2026-01-12T00:00:00.000Z"),
      new Date("2026-01-31T23:59:59.999Z"),
      beforeFebruary
    )

    expect(projected.map((a) => a.dateKey)).toEqual([
      "2026-01-14",
      "2026-01-21",
      "2026-01-28",
    ])
  })

  it("projects a one-off task from its due date when it has no start date", () => {
    const projected = buildProjectedAssignments(
      [
        makeTask({
          recurrence: null,
          startKey: null,
          startTime: "09:00",
          endTime: "11:00",
          endKey: "2026-01-20",
        }),
      ],
      new Date("2026-01-01T00:00:00.000Z"),
      new Date("2026-01-31T23:59:59.999Z"),
      beforeFebruary
    )

    expect(projected).toHaveLength(1)
    expect(projected[0]?.dateKey).toBe("2026-01-20")
    expect(projected[0]?.startDate?.toISOString()).toBe(
      "2026-01-20T09:00:00.000Z"
    )
    expect(projected[0]?.endDate?.toISOString()).toBe(
      "2026-01-20T11:00:00.000Z"
    )
  })

  it("projects nothing for an archived task", () => {
    const projected = buildProjectedAssignments(
      [makeTask({ archived: true })],
      february.from,
      february.to,
      beforeFebruary
    )

    expect(projected).toEqual([])
  })

  it("resolves timed occurrences in a non-UTC project zone", () => {
    const projected = buildProjectedAssignments(
      [
        makeTask({
          startTime: "21:00",
          endTime: "22:00",
          startKey: "2026-01-05",
          timeZone: "America/Bogota",
        }),
      ],
      new Date("2026-01-05T00:00:00.000Z"),
      new Date("2026-01-06T23:59:59.999Z"),
      beforeFebruary
    )

    // 21:00 in Bogotá (UTC-5) is 02:00Z the next day, still Jan 5 there.
    expect(projected).toHaveLength(1)
    expect(projected[0]?.dateKey).toBe("2026-01-05")
    expect(projected[0]?.startDate?.toISOString()).toBe(
      "2026-01-06T02:00:00.000Z"
    )
  })
})

describe("mergeCalendarAssignments", () => {
  it("drops a projected occurrence the same person already has materialized", () => {
    const merged = mergeCalendarAssignments(
      [makeAssignment()],
      [
        makeAssignment({ assignmentId: "p-ana", projected: true }),
        makeAssignment({
          assignmentId: "p-bob",
          userId: "user-2",
          userName: "Bob",
          projected: true,
        }),
      ]
    )

    expect(merged).toHaveLength(2)
    // The materialized row anchors the group; Bob's projection remains.
    expect(merged[0]?.assignmentId).toBe("a1")
    expect(merged[0]?.projected).toBe(false)
    expect(merged[1]?.userName).toBe("Bob")
  })
})
