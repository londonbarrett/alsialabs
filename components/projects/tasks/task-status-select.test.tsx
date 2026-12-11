import { describe, expect, it } from "vitest"
import { taskStatusColors } from "./task-status-select"

describe("taskStatusColors", () => {
  it("gives every status a colour that stands out from the background", () => {
    expect(taskStatusColors.todo).toContain("violet")
    expect(taskStatusColors.cancelled).toContain("orange")
    expect(Object.values(taskStatusColors).join(" ")).not.toMatch(
      /gray|slate|zinc|neutral/
    )
  })
})
