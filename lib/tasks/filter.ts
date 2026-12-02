import type { TaskStatus } from "@/lib/drizzle/schema"
import { isTerminalStatus } from "@/lib/util/project-roles"

export function isOpenAssignment(a: { status: string }): boolean {
  return !isTerminalStatus(a.status as TaskStatus)
}

