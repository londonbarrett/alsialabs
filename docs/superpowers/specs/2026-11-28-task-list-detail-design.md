# Project tasks: responsive list/table with route-driven detail

Date: 2026-11-28. Amended 2026-11-29 for route-driven detail. Amended
2026-12-02 for the detail header and 20-row assignment pages. Amended
2026-12-03 for the fixed Assignments title, the single-submit form, and the
closed-row layout refinements. Amended 2026-12-04 through 2026-12-08 for
server-streamed assignment pages, the split form, optimistic edits, mobile
empty states, the centred filter, archived-view add restrictions, sheet
scroll behaviour, and the project title treatment.

## Intent

The project tasks tab currently renders a wide, fixed seven-column table. On
small screens the table is hard to use, so a mobile list was added. The detail
is now driven by a real URL route instead of a query parameter, so a task can
be linked, reloaded and navigated back to. The old table remains on desktop as
an index, but its inline expandable assignment rows are removed — assignment
detail lives only in the route-driven panel.

The existing table row components stay in the codebase because the Expenses
tab still uses them. Do not delete `TasksTable` or those row components.

## Goals

- Desktop renders the seven-column table as an index with **no** inline
  expandable assignment rows.
- Mobile renders a responsive list of plain `<div>` rows; each row's task
  name is a `<Link>`.
- Selecting a task navigates to
  `/app/proyectos/{projectId}/tasks/{taskId}`. The route is the only
  selection state; there is no `?task=` query param.
- The detail opens as a right-side panel on desktop (`md+`) and a bottom
  sheet on mobile. Direct navigation and reload open the same detail.
- The detail shows a header using the mobile task list row's presentation at
  every width, a fixed "Assignments" title, and its assignments, including
  closed history with a "Cargar más" button. Status, cost and comment editing
  happen in a labelled form in the row.
- The detail's assignment list loads the 20 most recent rows, open and
  closed, in one page. Open rows are pinned to the top; the rest are ordered
  by occurrence date, newest first. "Cargar más" walks back through older
  pages of 20.
- The detail panel is produced by a Next.js intercepting route in a parallel
  slot, so the list/table remains mounted behind it.
- Closing the detail navigates to the project root; browser back works. An
  unknown or deleted task id redirects to the project root with `replace`.
- Open/archived filtering keeps working in both presentations.

## Non-goals

- No generic/reusable split-view or list-detail component. This is
  task-specific; reusing it in Expenses is out of scope.
- No toggle between table and list; the split is responsive at `md`.
- No inline assignment expansion in the desktop table.
- No new server actions, migrations, or task abilities. The existing history
  action gains an optional `includeOpen` flag; no new action is introduced.
- No changes to My Tasks or other project tabs.
- Comments remain in their existing sheet, not in the detail panel.

## Constraints / existing pieces

- Next.js 16 App Router. The tasks tab is `app/app/proyectos/[id]/(tasks)/page.tsx`;
  the project layout is `app/app/proyectos/[id]/layout.tsx` and already
  mounts `ProjectContextProvider` + `ProjectView`.
- `ProjectView`'s "My Projects" breadcrumb in the title header uses a back
  arrow icon and links to the projects list; there is no separate button.
  The title shows the project color as a small dot, matching the project
  card listing.
- `ProjectView` detects the active tab by exact pathname; a nested task
  route needs prefix matching so "Tareas" stays selected.
- Client state lives in `stores/project-tasks/`. The provider must be
  mounted in a layout shared by the list/table page and the task route so
  both share one optimistic store.
- `components/ui/sheet.tsx` provides `Sheet` with `side="right"|"bottom"`;
  `useIsMobile()` in `hooks/use-mobile.ts` is SSR-safe (server snapshot
  `false`, breakpoint 768px).
- `lib/tasks/list.ts` provides `selectTasks`, `visibleAssignments`,
  `assigneeIdentities`, `mergeClosedRows`, `sortClosedRows`,
  `freshlyClosedRows`; `lib/tasks/assignments.ts` provides `sortAssignments`.
- Translations: reuse existing `common.*` and `projects.tasks.*` keys;
  `messages/en.json` and `messages/es.json` must stay structurally identical.

## How it is built

### 1. Routing

- A route group `(tasks)` around the tasks pages holds a layout that mounts
  `ProjectTasksProvider` and declares the `@modal` parallel slot with a
  `default.tsx` returning `null`. Route groups do not change URLs. This
  layout renders `children` and `modal` as siblings; `ProjectView` stays in
  the parent `[id]/layout.tsx` and is **not** given a modal prop. Only the
  tasks routes fetch tasks and mount the store; Details/People/Expenses are
  untouched.
- `app/app/proyectos/[id]/(tasks)/tasks/[taskId]/page.tsx` renders the tasks
  index (`TasksCard`) plus `<TaskDetailRoute taskId>` as a sibling for direct
  visits and reloads. `TasksCard` itself renders no panel.
- `app/app/proyectos/[id]/(tasks)/@modal/(.)tasks/[taskId]/page.tsx`
  intercepts client-side navigation and renders only the detail panel in
  the slot, while the index page stays mounted in the `children` slot.
- Selection comes from route params via `useParams()`/`params`; there is no
  query-param or separate selection helper.
- Invalid or deleted ids redirect to `/app/proyectos/{projectId}` with
  `router.replace`.

### 2. Desktop table as an index

- `TasksTable` is presentational: seven columns, no caret and no `expanded`
  state. Its title is plain text and a row `onClick` navigates to the task
  route. `TaskOpenAssignmentRows` was deleted; `TaskClosedAssignmentRows` and
  `TaskHistoryPanel` remain because Expenses still uses them.
- `TasksCardDesktop` renders only the active filter view. The old React
  `<Activity>` boundaries are gone: there is no per-view local state to
  preserve, and the filter state stays in `TasksCard`.
- Row actions (edit, delete, comments, archive) stay in `ActionMenu`.
- `columnCount`, `assignmentColumnCount` and the expansion-related props are
  removed from the table's call site.

### 3. Mobile list of divs and links

- `task-list.tsx` (with `task-list-item.tsx`) renders `<div>` rows instead of `<ul>/<li>`. Each row has
  a `<Link>` covering the task name, summary and badges. The action menu
  stays outside the link.
- There is no `aria-label` selection button and no `aria-current` on a
  button; the link is the focusable element for opening the task.
- The empty state fills the card to the bottom of the viewport (the tasks
  tab drops the mobile bottom padding) and holds its message with an Add
  Task button beneath it, the pair aligned to the top of the empty area.
  The populated list reserves `pb-24` so its last row clears the fixed
  add control. The Open/Archived filter, the floating button and its label
  are hidden when the project has no tasks at all; they belong to the
  populated list only. New tasks are always open (the create payload has
  no `archived` field), so every add control is hidden in the Archived view,
  whose empty state shows only "No archived tasks yet". The desktop card
  title uses a `1fr auto 1fr` grid with explicit start columns so the
  visibility filter stays centered on phone and desktop, whether or not
  the add button is present.
- Mobile presentation details established earlier remain: no card chrome,
  title hidden, centred filter, 56px floating add button with its label
  beside it on a populated Open list (both hidden when the list is empty or
  the Archived filter is active), priority badge
  (no dropdown), badge row order assignees → overdue → priority →
  recurrence, summary row order date → status → total cost with icons, and
  the action menu positioned at the top-right of the row.

### 4. Detail panel

- A single `TaskDetailRoute` component reads the task from the shared store
  by `taskId` and is used by both the intercepted slot and the full route
  page. On a hard load the index and the detail are mounted once as siblings
  by the full route page; on soft navigation the index is the previous page
  in the `children` slot and only the slot renders the detail.
- `useIsMobile()` chooses right-side panel vs bottom sheet. Both use the
  `Sheet` primitive; the desktop width override uses
  `data-[side=right]:sm:max-w-md data-[side=right]:lg:max-w-lg`.
- Closing navigates to the project root. Browser back returns to the list
  because the detail was a real navigation. Scroll locking stays in the
  shared `Sheet` primitive: Base UI's modal dialog locks whichever element
  is the viewport scroller (`html` here) and restores it on close, so the
  panels do not add their own hook. A CSS rule in `app/globals.css` hides
  the `html` scrollbar while a sheet popup is open (`data-open`), without
  touching the primitive's lock or reserved gutter; Tailwind's
  `no-scrollbar` utility only hides an element's own scrollbar and is not
  a scroll lock.
- `TaskDetailContent`'s header reuses the `task-list-item.tsx` markup:
  the name, the `task-summary-row` (due date → status → total cost) and the
  `task-badge-row` (assignees → overdue → priority → recurrence). That
  mobile presentation is used at every width: the desktop-only
  priority/assignee summary spans were dropped and the badge row is no
  longer `md:hidden`. The row's
  `ActionMenu` is deliberately omitted. A visually hidden `SheetTitle`
  keeps the sheet accessible without duplicating the visible heading.
- `TaskDetailContent` renders an "Assignments" heading with a `ListChecks`
  icon, using the new `projects.tasks.assignments` key in both locale files.
  It lives in the non-scrolling `SheetHeader`, after the three header rows,
  so only the list scrolls; the scroll container's top padding preserves
  the gap below the title.
- Both detail route pages call `loadTaskAssignmentPage` on the server with
  the route's project and task ids. It runs `getTaskAssignmentHistory` with
  `includeOpen: true`, `limit: DETAIL_PAGE_SIZE` (20) and offset 0. The
  pages do **not** await it: the promise is passed through
  `TaskDetailRoute` → `TaskDetailPanel` → `TaskDetailContent`, where
  `AssignmentPageLoader` unwraps it with `use()` inside a `Suspense`
  boundary. The sheet therefore opens immediately with a spinner in the
  list area while the query streams. The shared `(tasks)` layout
  deliberately does **not** fetch this page: that would load 20
  assignments for every task in the project index.
- `TaskAssignmentList` delegates every task to one list-based pager
  (`TaskDetailHistorySection`) rather than splitting repeating and
  non-repeating presentations. The pager seeds its state from that server
  page and skips its mount fetch; only a membership change re-fetches from
  offset 0. "Cargar más" fetches the next server page whenever one exists
  and then widens the visible window; revealing an already-loaded extra
  row never consumes a click on its own; its container uses `pt-5 pb-2`.
  Store rows overlay seeded/fetched
  rows by id so optimistic status changes and
  just-created occurrences show immediately; dedupe and stale-response
  discard are retained. On a close, absorption **replaces** the seeded open
  copy with the store's terminal row before the spawn commit drops it — a
  later server reseed no longer shows a stale open form for a row that was
  just completed. `TaskDetailPanel` is keyed by `taskId` so switching tasks
  resets the pager's server seed.
- `getTaskAssignmentHistory` defaults `includeOpen` to false so the desktop
  table and Expenses history keep their 10-row, terminal-only pages. The
  detail route opts in explicitly through `loadTaskAssignmentPage`.
- The header stacks its name, summary, badge and title rows with `gap-3`;
  the sheet itself uses `gap-2` between the fixed header and the scroll
  container, whose `pt-1` preserves the title-to-list spacing. The closed
  row's Reopen/Edit controls are right-aligned in that row's last line.
- `AssignmentDetailsForm` owns the inline form presentation and its handlers;
  `TaskAssignmentRow` only chooses between the `open` and `closed` variants
  and owns the edit-session id. The form's values and mutations come from
  the colocated `useAssignmentDetailsForm` hook.
- An open assignment renders its status, cost and comment as one labelled
  form below the email: each `Field` has a visible `FieldLabel` tied by id
  to a full-width control, and Save is a full-width submit button. One Save
  commits whichever fields changed — status through the status action (so
  the repeat cascade stays server-side), then cost and comment through the
  details action. The assignment's due date carries a calendar icon.
- A terminal assignment keeps the status badge beside the email and never
  shows a status control; repeating tasks reject reopen server-side. Its
  cost, with a wallet icon, sits on the due-date row (hidden while editing).
  The last row holds the note, when present, followed by the controls:
  Reopen before Edit for non-repeating tasks. An owner/admin's Edit button
  opens the same labelled cost/comment form with Cancel and Save; Cancel
  restores the accepted baseline.

### 5. Tests

- `e2e/helpers/task-list.ts` selects rows by link instead of `listitem`.
- `e2e/task-list.spec.ts` uses route paths instead of `?task=`, covers
  direct load/reload and browser back, and keeps the mobile layout cases.
- The 13 desktop specs restored to table selectors are migrated again:
  caret expansion cases become "open the task route and use the side
  panel" cases. Expenses table assertions stay untouched.
- Unit tests for the removed selection helpers are removed; helpers that
  remain keep their tests.
- Unit coverage for the detail header's copied slots (and the absence of
  an action menu), the pager's 20-row/open-first/date-desc order and its
  server-seeded mount (no client fetch), the `includeOpen` history query,
  the pending server page's spinner fallback, the open row's labelled form,
  the closed row's badge plus Edit/Cancel
  flow, and the single-submit status/details save with baseline restore on
  cancel. An edit-session generation keeps a save that resolves after a new
  Edit click from closing or resetting the new form. Submit closes the form
  and applies the typed cost/comment immediately, before the request
  settles; a failed save restores the previous fields and a stale result
  never resets a newer session. This also makes closed rows that the store
  does not hold update instantly instead of needing a reload. Saved
  cost/comment overrides are reapplied to every fetched page so a
  membership-change refetch cannot replace them with a stale page.
- E2E status changes go through the row's Save button; the My Tasks table
  keeps its immediate status select.

### 6. Verification

`pnpm verify` and `pnpm test:e2e`, plus a browser check at `md` and mobile
widths.
