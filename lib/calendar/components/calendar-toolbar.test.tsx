import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { CalendarToolbar } from "./calendar-toolbar"

const labels = {
  today: "Today",
  month: "Month",
  week: "Week",
  day: "Day",
}

const navLinks = {
  today: "/app/calendario?view=month&from=2026-11-29&to=2027-01-02",
  prev: "/app/calendario?view=month&from=2026-10-25&to=2026-12-08",
  next: "/app/calendario?view=month&from=2026-12-25&to=2027-02-08",
  views: {
    month: "/app/calendario?view=month&from=2026-11-29&to=2027-01-02",
    week: "/app/calendario?view=week&from=2026-11-22&to=2026-12-13",
    day: "/app/calendario?view=day&from=2026-11-24&to=2026-12-09",
  },
}

describe("CalendarToolbar", () => {
  it("renders every control as a link and never a button", () => {
    const markup = renderToStaticMarkup(
      <CalendarToolbar
        title="December 2026"
        view="month"
        labels={labels}
        navLinks={navLinks}
      />
    )

    const escaped = (href: string) => href.replaceAll("&", "&amp;")

    expect(markup).not.toContain("<button")
    expect(markup).toContain(`href="${escaped(navLinks.today)}"`)
    expect(markup).toContain(`href="${escaped(navLinks.prev)}"`)
    expect(markup).toContain(`href="${escaped(navLinks.next)}"`)
    expect(markup).toContain(`href="${escaped(navLinks.views.month)}"`)
    expect(markup).toContain(`href="${escaped(navLinks.views.week)}"`)
    expect(markup).toContain(`href="${escaped(navLinks.views.day)}"`)
    expect(markup).toContain('aria-current="page"')
  })
})
