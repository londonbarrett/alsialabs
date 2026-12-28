# Calendar — Design

> Originally authored 2026-10-16; updated to reflect the assignment-driven,
> URL-navigable calendar with client-side schedule projection.

## Why this exists

The app's tasks are scheduled things, but their schedules are only visible on project subpages, one task at a time. The calendar gives a time-oriented view of the same data: what is due this week, which future occurrences are coming up, and how a period looks as a whole. It also doubles as a general-purpose date surface — clicking a day or an event is something callers hook into, not something the calendar decides.

To be usable in more than one place (and testable outside the app), the calendar is a portable component library under `lib/calendar/` with no knowledge of tasks, projects, or URLs. App-domain meaning — what a task event is, which colors and statuses mean what, and what each control links to — lives in the app's types and data-building layer. That split is the defining decision of the capability: the component renders arbitrary events and calls `dayHref`/`navLinks` for navigation; the app decides what those events and URLs are.

All user-facing calendar text comes in through props and i18n namespaces rather than being baked in, and locale behavior — especially the first day of the week — must be identical on server and client, so no part of it depends on runtime `Intl.Locale` data.

## Goals

- Provide a portable month/week/day calendar component with no app-specific logic.
- Render materialized assignments together with projected future occurrences from task schedules, including open-ended schedules with no due date.
- Keep the entire calendar state in the URL so links are shareable, reloadable, and work with browser Back/Forward.
- Make every navigation control a link (toolbar, month day numbers, "+N more", and week/day column headers).
- Fill the available viewport space with no whole-page scrollbar; only the 24-hour time grid scrolls internally.
- Present the calendar as a streamed, permissioned page at `/app/calendario`.

## Design

### Component boundary

`lib/calendar/` accepts `events`, `locale`, `weekStartsOn`, `hourHeight`, `startHour`, `maxMonthEvents`, `labels`, `navLinks`, `dayHref`, an optional `isPending` flag, and `onVisibleRangeChange`. `navLinks` supplies the href for Today/Previous/Next and each view switcher; `dayHref(date)` supplies the href for a month cell's day number and "+N more" link, and for a week/day column header. The library never fetches or knows about tasks or URL shapes; it renders `next/link` controls from those props. App-domain types (`CalendarEventMeta` with `projected`) live in `lib/types.ts`, outside the calendar.

### Views and toolbar

Three views — month, week, day — with month as the default. Every toolbar control and date header is a `next/link` with `scroll={false}`; no buttons remain for navigation. The active view link carries `aria-current="page"`. Titles are human-formatted per view and a spinner renders immediately after the title while `isPending` is true. Every view or period change reports the new visible range through `onVisibleRangeChange`.

### Time grid

Week and day views render a time grid: an hourly time gutter, an all-day row, 24 hourly columns, and an internal vertical scroll area (`data-slot="calendar-grid-scroll"`). The dashboard shell gives the page a definite viewport-derived height (`SidebarInset` `h-svh min-h-0`), so the grid fills the available space and only its own lane scrolls; no ancestor expands the document. Hour slots are `hourHeight` pixels tall, default 64. On open, the grid auto-scrolls so the working window defined by `startHour` (default 8) is visible.

Month view lays out the full `monthGrid` weeks (leading/trailing days included), caps chips at `maxMonthEvents` (default 3) with a "+N more" link to that day's day view, and clips rather than scrolls.

### Today and locale

The current day is highlighted in every view with an orange badge — translucent fill `bg-orange/20`, solid `border-orange`, orange text — wrapped around the day number in month cells, week-view column headers, and the day-view header. The first day of the week comes from static locale tables (`getFirstDayOfWeek`): Sunday for `en`, Monday for `es`, Saturday for `ar`.

### Event rendering

Events are `CalendarEvent` objects spanning the visible range, split into all-day and timed rendering. All-day events use an exclusive midnight end so they appear exactly once. Timed events are positioned at their wall-clock start time with overlap layout. Month cells hide start times for app events; grid views always show times.

Chips carry entity kind and task state: status icons colored via stroke utilities (`Check` for done, `X` for cancelled, `ArrowRightToLine` for in_progress, `Eye` for in_review, `TriangleAlert` for blocked), strikethrough for cancelled titles, and dimmed styling for past events. `meta.projected` marks events built only from schedule projections (no assignment row yet). The event detail dialog handles both materialized and projected events; projected ones have no assignee rows or overdue badge.

### URL state and navigation

`/app/calendario?view=month|week|day&from=YYYY-MM-DD&to=YYYY-MM-DD` is the single source of truth. `from` and `to` are the exact inclusive date keys sent to `getCalendarAssignments` — the rendered grid span (`monthGridRange` for month, the week's seven days for week, the single date for day), with no extra padding; the server's `resolveCalendarRange` adds a ±1-day timezone buffer. Defaults are `view=month` and today's month grid; malformed values fall back to those defaults and are normalized to canonical keys for the view.

`lib/calendar/util/url.ts` parses/canonicalizes the query and builds every toolbar href and `dayViewHref`:

- Today keeps the current view and sets `from`/`to` to today's period.
- Previous/Next step by one day, week, or month according to the view.
- View switchers keep the anchor date; when today is visible in the current period, they anchor on today instead so today stays in the newly selected view.
- Month day numbers and "+N more" link to that date's day view; week/day column headers do the same.

`components/calendar/use-calendar-url.ts` reads `useSearchParams()` behind Suspense so link navigation re-renders the client view without remounting it or refetching task schedules.

### Data layers

Data comes in two deliberately separate layers:

- `getCalendarTasks()` loads every visible task schedule once with the calendar page (no range filter, since future occurrences have no assignment rows to range-filter on). It enriches each task with project name/color/owner/timeZone, comment count, and the caller's visible assignees (owner/admin see all; collaborators see only their own). Dates cross as project-zone calendar keys (`startKey`, `endKey`) plus wall-clock times so the client needs no Temporal.
- `getCalendarAssignments({ from, to })` is called per visible period and returns only materialized `task_assignment` rows from `taskAssignmentDetailView`, enriched with project/zone/comment data and `dateKey` derived server-side via `zonedDateKey`.

A pure client function, `buildProjectedAssignments` (`lib/calendar/util/projected.ts`), expands the upfront task schedules into the visible period using calendar-key arithmetic: repeating tasks follow their recurrence/interval from the schedule start, bounded inclusively by the due date when set and open-ended otherwise; one-off tasks project their single window (falling back to the due date when there is no start date); archived tasks and occurrences before today never project. `mergeCalendarAssignments` drops any projected occurrence that the caller already has as a materialized assignment on that project-zone day, so real rows (with status and comment) always win. Because projection is synchronous over the upfront schedules, future assignments render instantly on load and on every navigation, without waiting for the assignments response.

`buildCalendarEvents` groups assignments by `taskId|dateKey` and produces `CalendarEvent`s placed on the project-zone day with the wall-clock time; `meta.projected` is true when every assignment in the group was projected.

### Navigating between ranges

Because navigation is through links, Next.js handles transitions and Back/Forward automatically. The calendar view is keyed by the URL state so its view/anchor always match the URL, while the upfront task schedules stay loaded in the persistent client wrapper. Assignments for the new period refetch and stale ones clear immediately; projections for the new visible range are computed synchronously, so future occurrences never wait on the server. Only the latest assignments response is applied.

## Non-goals

- App-domain logic inside `lib/calendar/`. Tasks, projects, colors, and URL shapes stay in app types and data-building layers.
- A server-side event builder or a server-side projector. `buildCalendarEvents` and `buildProjectedAssignments` run on the client against raw rows.
- Runtime locale negotiation via `Intl.Locale`. Week start is derived deterministically to keep SSR and client identical.
- Views beyond month, week, and day, or configurable `maxMonthEvents` beyond the default behavior of capping chips with "+N more".
- Persisting the calendar's visible range across page visits outside the URL.
