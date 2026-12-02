import { describe, expect, it } from "vitest"

import { isOpenAssignment } from "./filter"

describe("isOpenAssignment", () => {
  it("treats only terminal statuses as closed", () => {
    expect(isOpenAssignment({ status: "todo" })).toBe(true)
    expect(isOpenAssignment({ status: "blocked" })).toBe(true)
    expect(isOpenAssignment({ status: "in_review" })).toBe(true)
    expect(isOpenAssignment({ status: "done" })).toBe(false)
    expect(isOpenAssignment({ status: "cancelled" })).toBe(false)
  })
})
