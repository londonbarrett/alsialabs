// @vitest-environment jsdom
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const searchParams = vi.hoisted(() => ({ current: new URLSearchParams() }))

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams.current,
}))
vi.mock("next-intl", () => ({
  useLocale: () => "en",
}))

import { useCalendarUrl } from "./use-calendar-url"

const now = new Date(2026, 11, 11, 12, 0, 0) // Friday Dec 11 2026

describe("useCalendarUrl", () => {
  it("defaults to the current month when no params are present", () => {
    searchParams.current = new URLSearchParams()
    const { result } = renderHook(() => useCalendarUrl(now))

    expect(result.current.state).toEqual({
      view: "month",
      from: "2026-11-29",
      to: "2027-01-02",
    })
    expect(result.current.navLinks.today).toContain("view=month")
  })

  it("derives canonical state and nav links from URL params for any view", () => {
    searchParams.current = new URLSearchParams(
      "?view=week&from=2026-12-06&to=2026-12-12"
    )
    const { result } = renderHook(() => useCalendarUrl(now))

    expect(result.current.state).toEqual({
      view: "week",
      from: "2026-12-06",
      to: "2026-12-12",
    })
    expect(result.current.navLinks.views.day).toContain("view=day")
    expect(result.current.navLinks.next).not.toBe(
      result.current.navLinks.prev
    )
  })

  it("uses the locale's first day of week for week links", () => {
    searchParams.current = new URLSearchParams("?view=week")
    const { result } = renderHook(() => useCalendarUrl(now))

    // en locale starts Sunday: Dec 6 .. Dec 12.
    expect(result.current.state).toEqual({
      view: "week",
      from: "2026-12-06",
      to: "2026-12-12",
    })
  })
})
