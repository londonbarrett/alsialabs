import { describe, expect, it } from "vitest"

import {
  calendarNavLinks,
  calendarUrlState,
  calendarUrlHref,
  dayViewHref,
  inclusiveRangeFromKeys,
  parseCalendarUrl,
  visibleRangeFromUrl,
} from "./url"

const now = new Date(2026, 11, 11, 12, 0, 0) // Friday Dec 11 2026
const decMonth = calendarUrlState("month", now, 0)
const decWeek = calendarUrlState("week", now, 1)
const decDay = calendarUrlState("day", now, 1)

describe("calendarUrlState", () => {
  it("uses the exact rendered month grid as the URL range", () => {
    // December 2026 lays out as 5 Sunday-start weeks: Nov 29 .. Jan 2.
    expect(decMonth).toEqual({
      view: "month",
      from: "2026-11-29",
      to: "2027-01-02",
    })
    // Monday-start (es) lays out as Nov 30 .. Jan 3.
    expect(calendarUrlState("month", now, 1)).toEqual({
      view: "month",
      from: "2026-11-30",
      to: "2027-01-03",
    })
  })

  it("produces different ranges for week and day views", () => {
    expect(decWeek).toEqual({
      view: "week",
      from: "2026-12-07",
      to: "2026-12-13",
    })
    expect(decDay).toEqual({
      view: "day",
      from: "2026-12-11",
      to: "2026-12-11",
    })
  })

  it("round-trips the visible range through the URL keys", () => {
    const visible = visibleRangeFromUrl(decMonth.from, decMonth.to)
    expect(visible?.start.getFullYear()).toBe(2026)
    expect(visible?.start.getMonth()).toBe(10)
    expect(visible?.start.getDate()).toBe(29)
    expect(visible?.end.getFullYear()).toBe(2027)
    expect(visible?.end.getMonth()).toBe(0)
    expect(visible?.end.getDate()).toBe(3)
  })
})

describe("inclusiveRangeFromKeys", () => {
  it("turns inclusive URL keys into a full-day start/end window", () => {
    const range = inclusiveRangeFromKeys("2026-11-29", "2027-01-02")

    expect(range.from.getFullYear()).toBe(2026)
    expect(range.from.getMonth()).toBe(10)
    expect(range.from.getDate()).toBe(29)
    expect(range.from.getHours()).toBe(0)
    expect(range.to.getFullYear()).toBe(2027)
    expect(range.to.getMonth()).toBe(0)
    expect(range.to.getDate()).toBe(2)
    expect(range.to.getHours()).toBe(23)
    expect(range.to.getMinutes()).toBe(59)
  })
})

describe("parseCalendarUrl", () => {
  it("defaults to month and today when no params are present", () => {
    expect(parseCalendarUrl({}, now, 0)).toEqual(decMonth)
  })

  it("keeps a valid view with defaulted period", () => {
    expect(parseCalendarUrl({ view: "week" }, now, 1)).toEqual(decWeek)
  })

  it("accepts valid from/to keys and normalizes them for the view", () => {
    expect(
      parseCalendarUrl(
        { view: "month", from: decMonth.from, to: decMonth.to },
        now,
        0
      )
    ).toEqual(decMonth)
    expect(
      parseCalendarUrl({ view: "day", from: decDay.from, to: decDay.to }, now, 1)
    ).toEqual(decDay)
  })

  it("falls back to defaults for invalid view or date keys", () => {
    expect(
      parseCalendarUrl(
        { view: "year", from: "not-a-date", to: "2026-12-31" },
        now,
        0
      )
    ).toEqual(decMonth)
    expect(
      parseCalendarUrl(
        { from: "2026-02-31", to: "2026-03-01" },
        now,
        0
      )
    ).toEqual(decMonth)
    expect(
      parseCalendarUrl(
        { from: "2027-01-02", to: "2026-11-29" },
        now,
        0
      )
    ).toEqual(decMonth)
  })

  it("takes the first value when a param is repeated", () => {
    expect(
      parseCalendarUrl(
        { view: ["week", "day"], from: [decWeek.from], to: [decWeek.to] },
        now,
        1
      )
    ).toEqual(decWeek)
  })
})

describe("calendarNavLinks", () => {
  it("keeps the view and sets period to today on the Today link", () => {
    expect(calendarNavLinks(decWeek, now, 1).today).toBe(
      calendarUrlHref(decWeek)
    )
  })

  it("steps a month across a year boundary", () => {
    const links = calendarNavLinks(decMonth, now, 0)
    expect(links.prev).toBe(
      calendarUrlHref(calendarUrlState("month", new Date(2026, 10, 1), 0))
    )
    expect(links.next).toBe(
      calendarUrlHref(calendarUrlState("month", new Date(2027, 0, 1), 0))
    )
  })

  it("steps a week and a day by their own units", () => {
    const weekLinks = calendarNavLinks(decWeek, now, 1)
    expect(weekLinks.prev).toBe(
      calendarUrlHref(calendarUrlState("week", new Date(2026, 10, 30), 1))
    )
    expect(weekLinks.next).toBe(
      calendarUrlHref(calendarUrlState("week", new Date(2026, 11, 14), 1))
    )

    const dayLinks = calendarNavLinks(decDay, now, 1)
    expect(dayLinks.prev).toBe(
      calendarUrlHref(calendarUrlState("day", new Date(2026, 11, 10), 1))
    )
    expect(dayLinks.next).toBe(
      calendarUrlHref(calendarUrlState("day", new Date(2026, 11, 12), 1))
    )
  })

  it("switches views while keeping the same anchor date", () => {
    const pastMonth = calendarUrlState("month", new Date(2026, 0, 1), 0)
    const links = calendarNavLinks(pastMonth, now, 0)
    expect(links.views).toEqual({
      month: calendarUrlHref(pastMonth),
      week: calendarUrlHref(
        calendarUrlState("week", new Date(2026, 0, 1), 0)
      ),
      day: calendarUrlHref(calendarUrlState("day", new Date(2026, 0, 1), 0)),
    })
  })

  it("anchors the new view on today when today is visible in the current view", () => {
    const today = new Date(2026, 11, 26, 12, 0, 0) // Saturday Dec 26 2026
    const monthLinks = calendarNavLinks(decMonth, today, 0)
    expect(monthLinks.views).toEqual({
      month: calendarUrlHref(decMonth),
      // Sunday-start week containing Dec 26: Dec 20 .. Dec 26.
      week: "/app/calendario?view=week&from=2026-12-20&to=2026-12-26",
      day: "/app/calendario?view=day&from=2026-12-26&to=2026-12-26",
    })

    // From that week, switching to day also keeps today.
    const weekState = parseCalendarUrl(
      { view: "week", from: "2026-12-20", to: "2026-12-26" },
      today,
      0
    )
    expect(calendarNavLinks(weekState, today, 0).views.day).toBe(
      "/app/calendario?view=day&from=2026-12-26&to=2026-12-26"
    )
  })

  it("builds a day-view href for a single date", () => {
    expect(dayViewHref(new Date(2026, 11, 26))).toBe(
      "/app/calendario?view=day&from=2026-12-26&to=2026-12-26"
    )
  })

  it("builds hrefs from view, from and to", () => {
    expect(calendarUrlHref(decMonth)).toBe(
      "/app/calendario?view=month&from=2026-11-29&to=2027-01-02"
    )
  })
})
