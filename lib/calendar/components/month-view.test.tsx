import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import type { CalendarEvent, CalendarLabels } from "../types"
import { resolveLabels } from "../util/labels"
import { MonthView } from "./month-view"

vi.mock("@/components/calendar/event-detail-dialog", () => ({
  EventDetailDialog: () => null,
}))

const labels: CalendarLabels = resolveLabels({})
const anchor = new Date(2026, 11, 26)

function event(id: string, day: number): CalendarEvent {
  return {
    id,
    title: `Task ${id}`,
    start: new Date(2026, 11, day),
    end: new Date(2026, 11, day + 1),
    allDay: true,
  }
}

// 4 all-day events on Dec 26 with maxMonthEvents=3 -> "+1 more".
const events = [
  event("e1", 26),
  event("e2", 26),
  event("e3", 26),
  event("e4", 26),
]

const dayHref = (date: Date) => {
  const day = `${date.getDate()}`.padStart(2, "0")
  return `/app/calendario?view=day&from=2026-12-${day}&to=2026-12-${day}`
}

describe("MonthView", () => {
  it("renders the day number and the +N more label as links to the day view", () => {
    const markup = renderToStaticMarkup(
      <MonthView
        anchor={anchor}
        events={events}
        locale="en"
        weekStartsOn={0}
        maxMonthEvents={3}
        labels={labels}
        dayHref={dayHref}
      />
    )

    const href =
      "/app/calendario?view=day&amp;from=2026-12-26&amp;to=2026-12-26"
    const escaped = href.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    expect(markup).toMatch(
      new RegExp(`<a [^>]*href="${escaped}"[^>]*>\\+1 more</a>`)
    )
    expect(markup).toMatch(
      new RegExp(`<a [^>]*href="${escaped}"[^>]*><span[^>]*>26</span></a>`)
    )
    // No day-number or overflow buttons remain (event chips are still buttons).
    expect(markup).not.toMatch(
      /<button[^>]*><span[^>]*>\d+<\/span><\/button>/
    )
    expect(markup).not.toMatch(/<button[^>]*>\+\d+ more<\/button>/)
  })
})
