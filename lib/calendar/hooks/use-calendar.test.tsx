// @vitest-environment jsdom
import { renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { useCalendar } from "./use-calendar"

const anchor = new Date(2026, 11, 11, 12, 0, 0) // Friday Dec 11 2026

describe("useCalendar", () => {
  it("uses the rendered month grid as the month range", () => {
    const { result } = renderHook(() =>
      useCalendar({ initialView: "month", initialDate: anchor, weekStartsOn: 0 })
    )

    // 5 Sunday-start weeks for December 2026: Nov 29 .. Jan 3 (exclusive).
    expect(result.current.range.start.getFullYear()).toBe(2026)
    expect(result.current.range.start.getMonth()).toBe(10)
    expect(result.current.range.start.getDate()).toBe(29)
    expect(result.current.range.end.getFullYear()).toBe(2027)
    expect(result.current.range.end.getMonth()).toBe(0)
    expect(result.current.range.end.getDate()).toBe(3)
  })

  it("respects a Monday-first locale for the month grid", () => {
    const { result } = renderHook(() =>
      useCalendar({ initialView: "month", initialDate: anchor, weekStartsOn: 1 })
    )

    expect(result.current.range.start.getDate()).toBe(30)
    expect(result.current.range.start.getMonth()).toBe(10)
    expect(result.current.range.end.getDate()).toBe(4)
    expect(result.current.range.end.getMonth()).toBe(0)
  })
})
