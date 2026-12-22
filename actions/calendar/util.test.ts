import { afterEach, describe, expect, it, vi } from "vitest"

import { toDateKey } from "@/lib/util/schedule"
import { resolveCalendarRange } from "./util"

afterEach(() => {
  vi.useRealTimers()
})

describe("resolveCalendarRange", () => {
  it("widens explicit bounds by a day on each side", () => {
    const range = resolveCalendarRange({
      from: "2026-11-25",
      to: "2026-11-25",
    })

    expect(toDateKey(range.from)).toBe("2026-11-24")
    expect(toDateKey(range.to)).toBe("2026-11-26")
  })

  it("falls back to a ±91-day window around today for unusable bounds", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0))

    const range = resolveCalendarRange({ from: "not-a-date", to: "" })

    expect(toDateKey(range.from)).toBe("2025-10-16")
    expect(toDateKey(range.to)).toBe("2026-04-16")
    expect(range.to.getHours()).toBe(23)
  })

  it("keeps a valid bound and defaults only the missing side", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 15, 12, 0, 0))

    const range = resolveCalendarRange({ from: "2026-02-01" })

    expect(toDateKey(range.from)).toBe("2026-01-31")
    expect(toDateKey(range.to)).toBe("2026-04-16")
  })
})
