import { db } from "@/lib/drizzle/client"
import {
  projectMembershipTable,
  projectsTable,
  taskAssigneesTable,
  taskAssignmentDetailView,
  taskCommentsTable,
  tasksTable,
  usersTable,
} from "@/lib/drizzle/schema"
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm"
import { zonedDateKey } from "@/lib/time/zone"
import { CalendarAssignmentSchema, CalendarTaskSchema } from "./schemas"

/**
 * Drizzle emits the detail view's columns unqualified, so the view query
 * stands alone — joining `project` or `project_membership` (shared column
 * names) here would make the statement ambiguous. Visibility against the
 * project comes from a keyed lookup instead.
 */
async function getViewAssignmentRows(from: Date, to: Date) {
  return db
    .select({
      assignmentId: taskAssignmentDetailView.assignmentId,
      taskId: taskAssignmentDetailView.taskId,
      taskName: taskAssignmentDetailView.taskName,
      status: taskAssignmentDetailView.status,
      priority: taskAssignmentDetailView.taskPriority,
      startDate: taskAssignmentDetailView.startDate,
      endDate: taskAssignmentDetailView.endDate,
      startTime: taskAssignmentDetailView.startTime,
      projectId: taskAssignmentDetailView.projectId,
      userId: taskAssignmentDetailView.userId,
      comment: taskAssignmentDetailView.comment,
      userName: taskAssignmentDetailView.userName,
      userImage: taskAssignmentDetailView.userImage,
      recurrence: taskAssignmentDetailView.taskRecurrence,
    })
    .from(taskAssignmentDetailView)
    .where(
      and(
        isNotNull(taskAssignmentDetailView.startDate),
        // The view's date columns carry no type for drizzle, so a Date
        // parameter cannot be serialized against them: the bounds cross as
        // ISO strings, which Postgres compares as timestamps.
        sql`${taskAssignmentDetailView.startDate} >= ${from.toISOString()}`,
        sql`${taskAssignmentDetailView.startDate} <= ${to.toISOString()}`
      )
    )
    .orderBy(asc(taskAssignmentDetailView.startDate))
}

/**
 * Every task, unfiltered by date: future occurrences of a repeating task
 * have no assignment row to range-filter on, so the schedules load whole
 * with the page and the client expands them into whichever period is
 * visible.
 */
async function getTaskRows() {
  return db
    .select({
      id: tasksTable.id,
      name: tasksTable.name,
      priority: tasksTable.priority,
      startDate: tasksTable.startDate,
      endDate: tasksTable.endDate,
      recurrence: tasksTable.recurrence,
      interval: tasksTable.interval,
      daysOfWeek: tasksTable.daysOfWeek,
      startTime: tasksTable.startTime,
      endTime: tasksTable.endTime,
      projectId: tasksTable.projectId,
      archived: tasksTable.archived,
    })
    .from(tasksTable)
}

async function getTaskAssigneeRows(taskIds: string[]) {
  if (taskIds.length === 0) return []
  return db
    .select({
      taskId: taskAssigneesTable.taskId,
      userId: taskAssigneesTable.userId,
      userName: usersTable.name,
      userImage: usersTable.image,
    })
    .from(taskAssigneesTable)
    .innerJoin(usersTable, eq(taskAssigneesTable.userId, usersTable.id))
    .where(inArray(taskAssigneesTable.taskId, taskIds))
}

async function getProjectVisibilityRows(
  projectIds: string[],
  userId: string
) {
  return db
    .select({
      id: projectsTable.id,
      projectName: projectsTable.name,
      projectColor: projectsTable.color,
      timeZone: projectsTable.timeZone,
      primaryOwnerId: projectsTable.primaryOwnerId,
      projectOwnerName: sql<
        string | null
      >`coalesce(${usersTable.name}, ${usersTable.email})`,
      memberRole: projectMembershipTable.role,
    })
    .from(projectsTable)
    .leftJoin(
      usersTable,
      eq(projectsTable.primaryOwnerId, usersTable.id)
    )
    .leftJoin(
      projectMembershipTable,
      and(
        eq(projectMembershipTable.projectId, projectsTable.id),
        eq(projectMembershipTable.userId, userId)
      )
    )
    .where(inArray(projectsTable.id, projectIds))
}

async function getCommentCounts(taskIds: string[]) {
  return db
    .select({
      taskId: taskCommentsTable.taskId,
      cnt: sql<number>`count(*)::int`,
    })
    .from(taskCommentsTable)
    .where(inArray(taskCommentsTable.taskId, taskIds))
    .groupBy(taskCommentsTable.taskId)
}

async function getVisibleCalendarAssignments(
  userId: string,
  range: { from: Date; to: Date }
) {
  const viewRows = await getViewAssignmentRows(range.from, range.to)
  if (viewRows.length === 0) return []

  const projectIds = [...new Set(viewRows.map((row) => row.projectId))]
  const taskIds = [...new Set(viewRows.map((row) => row.taskId))]

  const [projectRows, countRows] = await Promise.all([
    getProjectVisibilityRows(projectIds, userId),
    getCommentCounts(taskIds),
  ])

  const projectsById = new Map(
    projectRows.map((row) => [row.id, row])
  )
  const countsByTask = new Map(
    countRows.map((row) => [row.taskId, row.cnt])
  )

  const visible = viewRows.filter((row) => {
    const project = projectsById.get(row.projectId)
    return (
      row.userId === userId ||
      project?.primaryOwnerId === userId ||
      project?.memberRole === "admin"
    )
  })

  return visible.map((row) => {
    const project = projectsById.get(row.projectId)
    // Every visible row has a project; UTC is a safe fallback if a row is
    // orphaned, since the schema requires a valid IANA zone.
    const timeZone = project?.timeZone ?? "UTC"
    // Coerce the view's raw driver strings first: `startDate` must be a real
    // Date before it can be resolved in the project's zone. `dateKey` is a
    // placeholder here — the schema requires it, but it is set below.
    const parsed = CalendarAssignmentSchema.parse({
      ...row,
      projectName: project?.projectName ?? "",
      projectColor: project?.projectColor ?? "",
      projectOwnerName: project?.projectOwnerName ?? null,
      timeZone,
      dateKey: "",
      commentCount: countsByTask.get(row.taskId) ?? 0,
    })
    // The client has no Temporal: resolve the project-zone calendar date
    // here, while the instant is still a server-side Date.
    return {
      ...parsed,
      dateKey: parsed.startDate
        ? zonedDateKey(parsed.startDate, timeZone)
        : "",
    }
  })
}

/**
 * Every task schedule the caller may project onto the calendar. Visibility
 * mirrors the assignments query: project owners and admins see every
 * assignee, a collaborator only their own (and only tasks they belong to).
 * Schedule bounds cross as project-zone date keys so the client can expand
 * occurrences with plain calendar arithmetic.
 */
async function getVisibleCalendarTasks(userId: string) {
  const taskRows = await getTaskRows()
  if (taskRows.length === 0) return []

  const projectIds = [...new Set(taskRows.map((row) => row.projectId))]
  const taskIds = taskRows.map((row) => row.id)

  const [projectRows, countRows, assigneeRows] = await Promise.all([
    getProjectVisibilityRows(projectIds, userId),
    getCommentCounts(taskIds),
    getTaskAssigneeRows(taskIds),
  ])

  const projectsById = new Map(
    projectRows.map((row) => [row.id, row])
  )
  const countsByTask = new Map(
    countRows.map((row) => [row.taskId, row.cnt])
  )
  const assigneesByTask = new Map<
    string,
    { userId: string; userName: string | null; userImage: string | null }[]
  >()
  for (const row of assigneeRows) {
    const list = assigneesByTask.get(row.taskId) ?? []
    list.push(row)
    assigneesByTask.set(row.taskId, list)
  }

  const tasks: ReturnType<typeof CalendarTaskSchema.parse>[] = []
  for (const task of taskRows) {
    const project = projectsById.get(task.projectId)
    if (!project) continue

    const managesProject =
      project.primaryOwnerId === userId || project.memberRole === "admin"
    const taskAssignees = assigneesByTask.get(task.id) ?? []
    const visibleAssignees = managesProject
      ? taskAssignees
      : taskAssignees.filter((a) => a.userId === userId)
    if (!managesProject && visibleAssignees.length === 0) continue

    const timeZone = project.timeZone ?? "UTC"
    tasks.push(
      CalendarTaskSchema.parse({
        taskId: task.id,
        taskName: task.name,
        priority: task.priority,
        recurrence: task.recurrence,
        interval: task.interval,
        daysOfWeek: task.daysOfWeek ?? [],
        startKey: task.startDate
          ? zonedDateKey(task.startDate, timeZone)
          : null,
        endKey: task.endDate ? zonedDateKey(task.endDate, timeZone) : null,
        startTime: task.startTime,
        endTime: task.endTime,
        archived: task.archived,
        timeZone,
        projectId: task.projectId,
        projectName: project.projectName,
        projectColor: project.projectColor,
        projectOwnerName: project.projectOwnerName,
        commentCount: countsByTask.get(task.id) ?? 0,
        assignees: visibleAssignees,
      })
    )
  }
  return tasks
}

const queries = { getVisibleCalendarAssignments, getVisibleCalendarTasks }

export default queries
