import type {
  CalendarAssignmentDTO,
  CalendarTaskAssigneeDTO,
  CalendarTaskDTO,
} from "@/actions/calendar/schemas"

/**
 * Client-side expansion of task schedules into the occurrences that have no
 * stored assignment row yet. Tasks load once with the page, so projecting
 * the visible period is synchronous — future assignments render instantly
 * while the period's real assignments are still being fetched, and
 * navigating months never waits on the server for them.
 *
 * All arithmetic happens on project-zone calendar keys (`YYYY-MM-DD`)
 * supplied by the server: no Temporal and no host-zone getters, mirroring
 * how `buildCalendarEvents` places events by `dateKey` + wall-clock time.
 * Real instants for the detail dialog are resolved from those wall-clock
 * values with `Intl` zone conversion.
 */

const DAY_MS = 86_400_000
const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const

function pad(value: number): string {
  return `${value}`.padStart(2, "0")
}

function dateKeyToMs(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number)
  return Date.UTC(year, (month || 1) - 1, day || 1)
}

function msToDateKey(ms: number): string {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(
    date.getUTCDate()
  )}`
}

function addDaysToKey(dateKey: string, days: number): string {
  return msToDateKey(dateKeyToMs(dateKey) + days * DAY_MS)
}

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((dateKeyToMs(toKey) - dateKeyToMs(fromKey)) / DAY_MS)
}

function weekdayName(dateKey: string): string {
  return WEEKDAYS[new Date(dateKeyToMs(dateKey)).getUTCDay()] ?? "sunday"
}

function mondayKey(dateKey: string): string {
  const day = new Date(dateKeyToMs(dateKey)).getUTCDay()
  return addDaysToKey(dateKey, day === 0 ? -6 : 1 - day)
}

type ZonedParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant)
  const values: Record<string, number> = {}
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = Number(part.value)
  }
  return {
    year: values.year ?? 1970,
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  }
}

/** Calendar date (`YYYY-MM-DD`) of an instant in the given zone. */
function zonedKeyOf(instant: Date, timeZone: string): string {
  const parts = zonedParts(instant, timeZone)
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`
}

/**
 * The instant a wall-clock date/time resolves to in the given zone, found
 * by correcting a UTC guess against the zone's actual clock reading —
 * `Intl` goes instant→wall-clock, so iterate until the readings agree
 * (this keeps the right wall time across DST changes).
 */
function wallClockDate(
  dateKey: string,
  time: string | null,
  timeZone: string
): Date {
  const [year, month, day] = dateKey.split("-").map(Number)
  const [hour, minute] = (time || "00:00").split(":").map(Number)
  const desired = Date.UTC(
    year,
    (month || 1) - 1,
    day || 1,
    hour || 0,
    minute || 0
  )
  let ms = desired
  for (let i = 0; i < 3; i++) {
    const parts = zonedParts(new Date(ms), timeZone)
    const wallAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    )
    const diff = desired - wallAsUtc
    if (diff === 0) break
    ms += diff
  }
  return new Date(ms)
}

type ProjectedPerson = {
  userId: string | null
  userName: string | null
  userImage: string | null
}

function toProjectedAssignment(
  task: CalendarTaskDTO,
  person: ProjectedPerson,
  dateKey: string,
  startDate: Date,
  endDate: Date
): CalendarAssignmentDTO {
  return {
    assignmentId: `projected-${task.taskId}-${
      person.userId ?? "unassigned"
    }-${dateKey}`,
    taskId: task.taskId,
    taskName: task.taskName,
    status: "todo",
    priority: task.priority,
    startDate,
    endDate,
    timeZone: task.timeZone,
    startTime: task.startTime,
    dateKey,
    projectId: task.projectId,
    projectName: task.projectName,
    projectColor: task.projectColor,
    projectOwnerName: task.projectOwnerName,
    userId: person.userId,
    userName: person.userName,
    userImage: person.userImage,
    comment: null,
    commentCount: task.commentCount,
    recurrence: task.recurrence,
    projected: true,
  }
}

/**
 * The occurrences of every task schedule that fall inside `[from, to]` but
 * have no stored assignment row yet. Repeating tasks expand from their
 * schedule start — bounded by the due-date key when set, open-ended
 * otherwise — and a one-off task projects its single window, falling back
 * to the due date when it has no start date. Only today-or-future
 * occurrences in the project zone are projected; archived tasks never are.
 */
export function buildProjectedAssignments(
  tasks: CalendarTaskDTO[],
  from: Date,
  to: Date,
  now: Date = new Date()
): CalendarAssignmentDTO[] {
  const projected: CalendarAssignmentDTO[] = []

  for (const task of tasks) {
    if (task.archived) continue
    const timeZone = task.timeZone
    const todayKey = zonedKeyOf(now, timeZone)
    const firstKey = addDaysToKey(zonedKeyOf(from, timeZone), -1)
    const lastKey = addDaysToKey(zonedKeyOf(to, timeZone), 1)
    const people: ProjectedPerson[] =
      task.assignees.length > 0
        ? (task.assignees as CalendarTaskAssigneeDTO[])
        : [{ userId: null, userName: null, userImage: null }]

    const pushOccurrence = (
      dateKey: string,
      startDate: Date,
      endDate: Date
    ): void => {
      // Match the instant window `buildCalendarEvents` filters by: the ±1
      // key buffer only widens the calendar-day scan across zones.
      if (
        startDate.getTime() < from.getTime() ||
        startDate.getTime() > to.getTime()
      ) {
        return
      }
      for (const person of people) {
        projected.push(
          toProjectedAssignment(task, person, dateKey, startDate, endDate)
        )
      }
    }

    if (!task.recurrence) {
      const dateKey = task.startKey ?? task.endKey
      if (!dateKey) continue
      if (dateKey < todayKey || dateKey < firstKey || dateKey > lastKey) {
        continue
      }
      const startDate = wallClockDate(dateKey, task.startTime, timeZone)
      const endDate = task.endTime
        ? wallClockDate(task.endKey ?? dateKey, task.endTime, timeZone)
        : startDate
      pushOccurrence(dateKey, startDate, endDate)
      continue
    }

    const interval = task.interval > 0 ? task.interval : 1
    // No start date: anchor the series on the first day of the period,
    // the same arbitrary anchor the spawning rule effectively uses then.
    const anchorKey = task.startKey ?? firstKey
    const weeklyDays =
      task.daysOfWeek.length > 0
        ? task.daysOfWeek
        : [weekdayName(anchorKey)]
    const anchorMonday = mondayKey(anchorKey)

    for (
      let dateKey = firstKey;
      dateKey <= lastKey;
      dateKey = addDaysToKey(dateKey, 1)
    ) {
      if (dateKey < todayKey || dateKey < anchorKey) continue
      if (task.endKey && dateKey > task.endKey) break

      let matches = false
      if (task.recurrence === "daily") {
        matches = daysBetween(anchorKey, dateKey) % interval === 0
      } else if (weeklyDays.includes(weekdayName(dateKey))) {
        const weeks = daysBetween(anchorMonday, mondayKey(dateKey)) / 7
        matches = weeks >= 0 && weeks % interval === 0
      }
      if (!matches) continue

      const startDate = wallClockDate(dateKey, task.startTime, timeZone)
      const endDate = task.endTime
        ? wallClockDate(dateKey, task.endTime, timeZone)
        : startDate
      pushOccurrence(dateKey, startDate, endDate)
    }
  }

  return projected
}

/**
 * Real assignments first, then the projections that don't duplicate them:
 * a projected occurrence is dropped when that person already has a
 * materialized assignment on the same project-zone day, so the real row
 * (status, comment) always wins. Sorted by start, real rows first at the
 * same instant so event groups anchor on them.
 */
export function mergeCalendarAssignments(
  real: CalendarAssignmentDTO[],
  projected: CalendarAssignmentDTO[]
): CalendarAssignmentDTO[] {
  const materializedKeys = new Set(
    real.map((a) => `${a.taskId}|${a.userId ?? ""}|${a.dateKey}`)
  )
  return [
    ...real,
    ...projected.filter(
      (a) =>
        !materializedKeys.has(`${a.taskId}|${a.userId ?? ""}|${a.dateKey}`)
    ),
  ].sort((a, b) => {
    const byStart =
      (a.startDate?.getTime() ?? 0) - (b.startDate?.getTime() ?? 0)
    return byStart !== 0 ? byStart : Number(a.projected) - Number(b.projected)
  })
}
