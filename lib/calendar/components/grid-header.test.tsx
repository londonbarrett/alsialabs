import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { GridHeader } from "./grid-header"

const days = [
  new Date(2026, 11, 20),
  new Date(2026, 11, 21),
  new Date(2026, 11, 22),
]

const dayHref = (date: Date) => {
  const day = `${date.getDate()}`.padStart(2, "0")
  return `/app/calendario?view=day&from=2026-12-${day}&to=2026-12-${day}`
}

describe("GridHeader", () => {
  it("renders each week day title as a link to its day view", () => {
    const markup = renderToStaticMarkup(
      <GridHeader days={days} locale="en" dayHref={dayHref} />
    )

    expect(markup).not.toContain("<button")
    for (const date of days) {
      const escapedHref = dayHref(date).replaceAll("&", "&amp;")
      expect(markup).toMatch(
        new RegExp(
          `<a [^>]*href="${escapedHref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>.*?${date.getDate()}</span></a>`
        )
      )
    }
  })
})
