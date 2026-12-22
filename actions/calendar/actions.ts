"use server"

import { sessionAction } from "@/actions/safe-action"
import { z } from "zod"
import queries from "./queries"
import {
  CalendarAssignmentSchema,
  CalendarRangeSchema,
  CalendarTaskSchema,
} from "./schemas"
import { resolveCalendarRange } from "./util"

export const getCalendarAssignments = sessionAction
  .inputSchema(CalendarRangeSchema)
  .metadata({})
  .outputSchema(z.array(CalendarAssignmentSchema))
  .action(async ({ parsedInput, ctx }) => {
    const range = resolveCalendarRange(parsedInput)

    return queries.getVisibleCalendarAssignments(
      ctx.session.user.id,
      range
    )
  })

/** All visible task schedules, loaded once with the page for instant client-side projection. */
export const getCalendarTasks = sessionAction
  .metadata({})
  .outputSchema(z.array(CalendarTaskSchema))
  .action(async ({ ctx }) => {
    return queries.getVisibleCalendarTasks(ctx.session.user.id)
  })
