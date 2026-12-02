# Task List with Sliding Detail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the desktop table as an index and the mobile responsive list, with a route-driven task detail that opens as a side panel on desktop and a bottom sheet on mobile.

**Architecture:** A route group around the tasks pages owns `ProjectTasksProvider` and a `@modal` parallel slot. Navigating to `/app/proyectos/{projectId}/tasks/{taskId}` is intercepted into the slot for in-app clicks and rendered as a full route on direct load; the detail reads the task from the shared store. The table has no inline assignment expansion; the list uses plain `div` rows with `Link`s. Assignment editing reuses `useAssignmentDetailsForm` and existing status primitives in list markup.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Zustand optimistic store, shadcn/ui `Sheet`, react-hook-form, next-intl, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-28-task-list-detail-design.md`

## Global Constraints

- **No `<table>` markup anywhere in the new UI** — not in the task list, not in the detail, not in the assignment list.
- `TasksTable` renders on desktop as an index with no expandable assignment rows; its row components remain on disk for Expenses. No toggle, no test-only flag, no skipped specs.
- Selection is the route `/app/proyectos/{projectId}/tasks/{taskId}`; there is no `?task=` parameter. Closing navigates to the project root and an invalid/deleted id redirects there with `replace`.
- The detail stays open across Open/Archived filter changes and archiving of the selected task; it closes when the task no longer exists in the store.
- No generic/master-detail component; this is task-specific.
- All mutations go through existing `useProjectTasksActions`. No new server actions, Zod schemas, or migrations.
- Translations: reuse existing `common.*` and `projects.tasks.*` keys; `messages/en.json` and `messages/es.json` must remain structurally identical. Do not rename dynamic key-map keys.
- Every form uses react-hook-form; event handlers of two lines or more use `useCallback`; one component per file.
- E2E specs import `test`/`expect` from `./fixtures` and use `signInAs("<role>")`; Playwright locale is `es-ES`, baseURL `http://localhost:3100`.
- **Do not commit or push without explicit user permission** (`AGENTS.md`); commit steps are intentionally omitted from every task.
- Verification for the whole branch: `pnpm verify` and `pnpm test:e2e`.

## Review Focus

- **Unknown or deleted `?task=` id** — a shared/stale link must not render an empty detail or leave an orphan param. Test: Task 1 `parseTaskParam`/`resolveSelectedTaskId` unit cases; Task 5 E2E deep-link-with-bad-id case.
- **Mobile viewport** — must get the bottom sheet, not the desktop side panel, and the list behind it must remain usable after close. Test: Task 5 E2E with `test.use({ viewport: ... })`.
- **Terminal assignment rows** — must show a badge (and Reopen for managers on non-recurring tasks), never a status select; cost/comment stay editable. Test: Task 2 permission-helper unit cases; Task 5 E2E detail case.
- **Stale selection after filter switch / archive / delete** — detail survives the first two, closes on delete. Test: Task 5 E2E stale-selection case.
- **Row action buttons inside a list item** — edit/delete/comments/archive must not open the detail. Test: Task 5 E2E action-menu case.
- **Expenses table must not change** — mixed specs have `/gastos` assertions that must stay table-based. Test: Task 8 E2E runs of `expense-task-costs.spec.ts` and `expense-task-layout.spec.ts`.

---

### Task 1: URL selection state

**Files:**
- Create: `lib/tasks/selection.ts`
- Create: `lib/tasks/selection.test.ts`
- Create: `components/projects/tasks/use-task-detail-selection.ts`
- Modify: `app/app/proyectos/[id]/page.tsx` (wrap the client view in `Suspense`)

**Interfaces:**
- Consumes: `TaskWithAssignmentsDTO` from `@/actions/tasks/schemas`; `useProjectTasksState()` from `@/stores/project-tasks/use-project-tasks-state`.
- Produces:
  - `parseTaskParam(value: string | string[] | undefined): string | undefined`
  - `resolveSelectedTaskId(tasks: TaskWithAssignmentsDTO[], value: string | string[] | undefined): string | undefined`
  - `taskDetailHref(pathname: string, taskId?: string): string`
  - `useTaskDetailSelection(): { selectedTaskId: string | undefined; selectTask(taskId: string): void; closeDetail(): void }`
- Later tasks use `useTaskDetailSelection()` only; they never read `useSearchParams` directly.

- [ ] **Step 1: Write failing unit tests for the pure helpers**

Create `lib/tasks/selection.test.ts` with cases:
- `parseTaskParam` returns `undefined` for `undefined`, `[]`, `[""]`, and `"  "`; returns the single string for `"abc"` and `["abc"]`; returns `undefined` for `["a", "b"]`.
- `resolveSelectedTaskId` returns the param when a task with that id is in the list; returns `undefined` for an unknown id and for a deleted task; returns `undefined` when the param is absent.
- `taskDetailHref("/app/proyectos/p1", "t 1")` returns `"/app/proyectos/p1?task=t%201"`; `taskDetailHref("/app/proyectos/p1")` returns `"/app/proyectos/p1"`.

- [ ] **Step 2: Run the tests and verify they fail**

Run: `pnpm vitest run lib/tasks/selection.test.ts`
Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement `lib/tasks/selection.ts`**

Implement the three pure functions with the exact signatures above. `resolveSelectedTaskId` calls `parseTaskParam` then checks `tasks.some((task) => task.id === id)`. `taskDetailHref` uses `encodeURIComponent` and omits the query string when no id is given.

- [ ] **Step 4: Run the tests and verify they pass**

Run: `pnpm vitest run lib/tasks/selection.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement `useTaskDetailSelection`**

In `components/projects/tasks/use-task-detail-selection.ts`, call `usePathname()`, `useSearchParams()`, `useRouter()`, and `useProjectTasksState()`. Derive `selectedTaskId` with `resolveSelectedTaskId(tasks, rawParam)`. `selectTask` and `closeDetail` are `useCallback`-wrapped and call `router.replace(taskDetailHref(pathname, id), { scroll: false })`.

- [ ] **Step 6: Add a Suspense boundary to the page**

In `app/app/proyectos/[id]/page.tsx`, wrap `<TasksCard />` in `<Suspense fallback={null}>`. Keep the existing `getTasks` fetch and provider unchanged.

- [ ] **Step 7: Verify types and lint for this task**

Run: `pnpm typecheck && pnpm eslint lib/tasks/selection.ts lib/tasks/selection.test.ts components/projects/tasks/use-task-detail-selection.ts app/app/proyectos/[id]/page.tsx`
Expected: PASS with no warnings.

---

### Task 2: Shared assignment permission helper

**Files:**
- Create: `components/projects/tasks/assignment-permissions.ts`
- Create: `components/projects/tasks/assignment-permissions.test.ts`
- Modify: `components/projects/tasks/task-open-assignment-rows.tsx` (use the helper instead of its local `getAllowedStatuses`)

**Interfaces:**
- Consumes: `ALL_TASK_STATUSES`, `COLLABORATOR_TASK_STATUSES`, `TaskAssignmentDTO`, `TaskStatus` from `@/actions/tasks/schemas`; `isTerminalStatus` from `@/lib/util/project-roles`.
- Produces: `getAllowedAssignmentStatuses(input: { isOwner: boolean; isAdmin: boolean; isCollaborator: boolean; currentUserId: string; assignment: Pick<TaskAssignmentDTO, "userId" | "status"> }): readonly TaskStatus[] | null` — returns `null` for terminal rows, `ALL_TASK_STATUSES` for owner/admin, `COLLABORATOR_TASK_STATUSES` for a collaborator's own non-terminal row, otherwise `null`.

- [ ] **Step 1: Write failing unit tests**

Cover: terminal row returns `null` even for owner; owner/admin non-terminal returns all statuses; collaborator on own row returns collaborator statuses; collaborator on someone else's row returns `null`; viewer returns `null`.

- [ ] **Step 2: Run and confirm failure**

Run: `pnpm vitest run components/projects/tasks/assignment-permissions.test.ts`
Expected: FAIL — module does not exist.

- [ ] **Step 3: Implement the helper and switch the retained table row to it**

Create the helper with the exact signature above. In `task-open-assignment-rows.tsx`, replace the local `getAllowedStatuses` body with a call to `getAllowedAssignmentStatuses({ isOwner, isAdmin, isCollaborator, currentUserId, assignment })`, keeping the existing `allowed` variable and rendering unchanged.

- [ ] **Step 4: Run and confirm passing**

Run: `pnpm vitest run components/projects/tasks/assignment-permissions.test.ts`
Expected: PASS.

- [ ] **Step 5: Verify types and lint**

Run: `pnpm typecheck && pnpm eslint components/projects/tasks/assignment-permissions.ts components/projects/tasks/assignment-permissions.test.ts components/projects/tasks/task-open-assignment-rows.tsx`
Expected: PASS with no warnings.

---

### Task 3: Task list view and TasksCard wiring

**Files:**
- Create: `components/projects/tasks/tasks-list.tsx`
- Modify: `components/projects/tasks/tasks-card.tsx`
- Test: `e2e/task-list.spec.ts` (added in Task 5; this task verifies by typecheck/lint and existing E2E compile)

**Interfaces:**
- Consumes: Task 1's `useTaskDetailSelection()`; `selectTasks` from `@/lib/tasks/list`; `useProjectTasksState`, `useProjectContextState`; `ActionMenu`, `createTaskArchiveAction`, `TaskPrioritySelect`, `TaskAssigneeStack`, `formatAssignmentDueDate`, `Money`, `TaskArchiveDialog`.
- Produces: `TasksList(props: { tasks: TaskWithAssignmentsDTO[]; selectedTaskId?: string; onSelect: (taskId: string) => void; onPriorityChange: (taskId: string, priority: TaskPriorityDTO) => void; onDelete: (taskId: string) => Promise<void>; onEdit: (task: TaskWithAssignmentsDTO) => void; onArchive: (taskId: string, closeAs: "done" | "cancelled") => void; onUnarchive: (taskId: string) => void; onComments: (task: TaskWithAssignmentsDTO) => void })`. The list item's selection button has `aria-label` exactly equal to `task.name`.

- [ ] **Step 1: Build the list component**

Create `tasks-list.tsx` with the exact prop type above. Render `<ul>` of `<li>` items. Each item contains:
  - a `<button aria-label={task.name}>` showing name, recurrence badge, status summary (`openCount`/`closedCount`/`common.unassigned`), due date with overdue badge, `Money` total, `TaskPrioritySelect` (owner/admin only, otherwise translated priority text), and `TaskAssigneeStack` using `assigneeIdentities(task.assigneeIds, visibleAssignments(...), task.assignments, members)`;
  - an `ActionMenu` outside the button, using `createTaskArchiveAction` and the same handlers as the table, plus comments and edit/delete;
  - a visible selected state when `selectedTaskId === task.id`.
  Use `cn()` for class merging and `useCallback` for the selection handler. No `<table>`/`<tr>`/`<td>` anywhere.

- [ ] **Step 2: Wire TasksCard to the list**

In `tasks-card.tsx`: call `useTaskDetailSelection()`; keep `filter` state and the action callbacks from `tableProps` (excluding `onStatusChange`, which the detail owns); render `<TasksList>` with `selectTasks(tasks, filter)` and the resolved `selectedTaskId`; keep `TaskDialog` and `ProjectTaskCommentsPanel` unchanged. Remove the `VIEWS` constant, `Activity` import/JSX, `TasksTable` import, and the two `TasksTable` instances.

- [ ] **Step 3: Clear an orphaned selection**

In `TasksCard`, add an effect: when `selectedTaskId` is defined and no task in `tasks` has that id, call `closeDetail()`. Guard so it only runs after the store has been seeded.

- [ ] **Step 4: Verify types and lint**

Run: `pnpm typecheck && pnpm eslint components/projects/tasks/tasks-list.tsx components/projects/tasks/tasks-card.tsx`
Expected: PASS with no warnings. `TasksTable` remains on disk with no consumers.

---

### Task 4: Sliding detail panel and editable assignment list

**Files:**
- Create: `components/projects/tasks/task-detail-panel.tsx`
- Create: `components/projects/tasks/task-detail-content.tsx`
- Create: `components/projects/tasks/task-assignment-list.tsx`
- Modify: `components/projects/tasks/tasks-card.tsx` (mount the panel)

**Interfaces:**
- Consumes: Task 1's `closeDetail()`; Task 2's `getAllowedAssignmentStatuses`; `useAssignmentDetailsForm`, `MoneyInput`, `Money`, `Input`, `Button`, `TaskStatusSelect`, `taskStatusColors`, `useIsMobile`, `Sheet`/`SheetContent`/`SheetHeader`/`SheetTitle`, `visibleAssignments`, `sortAssignments`, `formatAssignmentDueDate`.
- Produces:
  - `TaskDetailPanel(props: { task: TaskWithAssignmentsDTO; onClose: () => void; onStatusChange: (taskId: string, assignmentId: string, status: TaskStatus) => void }): JSX.Element`
  - `TaskDetailContent(props: { task: TaskWithAssignmentsDTO; onStatusChange: (taskId: string, assignmentId: string, status: TaskStatus) => void }): JSX.Element`
  - `TaskAssignmentList(props: { task: TaskWithAssignmentsDTO; onStatusChange: (taskId: string, assignmentId: string, status: TaskStatus) => void }): JSX.Element`

- [ ] **Step 1: Build the assignment list**

Create `task-assignment-list.tsx`. Render `<ul>` with one `<li>` per `sortAssignments(visibleAssignments(task.assignments, task.recurrence))`. Each item shows avatar, name/email, a `TaskStatusSelect` when `getAllowedAssignmentStatuses(...)` is non-null (otherwise a `Badge`, plus `projects.tasks.reopen` button when terminal, `(isOwner || isAdmin)`, and `task.recurrence === null`), the occurrence date via `formatAssignmentDueDate(endDate, locale, timeZone, null)`, and cost/comment fields wired to `useAssignmentDetailsForm({ projectId, taskId, assignmentId, cost, comment, terminal, ... })` with `MoneyInput`, `Input`, and a Save `Button` using `isDirty`/`isSubmitting`. Gate editable cost/comment fields on `isOwner || isAdmin`; read-only rows show `Money` and the comment text. Use `useCallback` for the status handler. No table markup.

- [ ] **Step 2: Build the shared detail body**

Create `task-detail-content.tsx`. Render a `SheetHeader` with the task name as `SheetTitle` plus status summary, due date, priority, total cost, and recurrence/overdue indicators, then `<TaskAssignmentList task={task} onStatusChange={onStatusChange} />` in a scrollable region. Derive the status summary inline with the same `isOpenAssignment` / `task.closedCount` / `common.unassigned` logic used in `tasks-list.tsx`; do not add a new store slice or shared helper.

- [ ] **Step 3: Build the responsive panel**

Create `task-detail-panel.tsx`. Use `useIsMobile()` from `@/hooks/use-mobile`. Render `<Sheet open onOpenChange={(open) => { if (!open) onClose() }}>` with one `SheetContent`:
  - mobile (`isMobile === true`): `side="bottom"`, `className="max-h-[85vh] overflow-y-auto rounded-t-xl"`;
  - desktop: `side="right"`, `className="sm:max-w-md lg:max-w-lg overflow-y-auto"`.
  Both render `<TaskDetailContent task={task} onStatusChange={onStatusChange} />`. The SSR snapshot of `useIsMobile` is `false`, so desktop is the server render.

- [ ] **Step 4: Mount the panel in TasksCard**

When `selectedTaskId` resolves to a task, render `<TaskDetailPanel task={selectedTask} onClose={closeDetail} onStatusChange={updateAssignmentStatusFromStore} />` where the status callback mirrors the existing `tableProps.onStatusChange`. Keep the detail mounted only while a task is selected.

- [ ] **Step 5: Verify types and lint**

Run: `pnpm typecheck && pnpm eslint components/projects/tasks/task-detail-panel.tsx components/projects/tasks/task-detail-content.tsx components/projects/tasks/task-assignment-list.tsx components/projects/tasks/tasks-card.tsx`
Expected: PASS with no warnings.

---

### Task 5: New E2E spec and shared selectors

**Files:**
- Create: `e2e/helpers/task-list.ts`
- Create: `e2e/task-list.spec.ts`

**Interfaces:**
- Produces:
  - `taskItem(page: Page, name: string): Locator` — list item containing the exact task name.
  - `selectTask(page: Page, name: string): Promise<Locator>` — clicks the item's `aria-label=name` button and returns `page.getByRole("dialog")`.
  - `assignmentItem(detail: Locator, email: string): Locator` — list item in the detail containing the email.

- [ ] **Step 1: Create the helper**

Implement the three functions with the exact signatures above. Use `getByRole("listitem").filter(...)`, `getByRole("button", { name, exact: true })`, and `getByRole("dialog")`. Do not use row/cell/table selectors.

- [ ] **Step 2: Write the spec's first group of tests**

In `e2e/task-list.spec.ts`, import from `./fixtures`. With `signInAs("super")` and the seeded fixture project, cover:
- the tasks tab renders list items and **no** `getByRole("table")`;
- clicking a task writes `?task=<id>` into the URL and opens a dialog with the task name;
- closing the dialog removes `?task=`;
- direct navigation to `/app/proyectos/{id}?task=<id>` opens the detail;
- an unknown `?task=<not-a-real-id>` shows no dialog and no crash.

- [ ] **Step 3: Write the detail editing tests**

Cover:
- the detail lists assignments by user email;
- owner changes an assignment status via `getByRole("combobox")` and sees the new badge;
- owner edits cost and comment with `getByRole("textbox", { name: "Costo" })` / `"Comentarios"` and `getByRole("button", { name: "Guardar" })`, reloads the page with the same `?task=` and sees the saved values;
- a terminal assignment shows a badge and a `Reabrir` button instead of a combobox.

- [ ] **Step 4: Write responsive and stale-selection tests**

Add a `test.describe` with `test.use({ viewport: { width: 390, height: 844 } })` asserting the dialog's bounding box starts below half the viewport height and its width is at most 390px, and that closing it returns to the list. Add tests asserting: switching Open/Archived keeps the detail open for a selected task; archiving a selected task keeps the detail open; deleting a selected task closes the dialog and clears `?task=`; clicking an action-menu button inside a list item does not open the detail.

- [ ] **Step 5: Run the new spec**

Run: `pnpm test:e2e e2e/task-list.spec.ts`
Expected: PASS.

---

### Task 6: Migrate pure tasks-table specs

**Files:**
- Modify: `e2e/task-filter.spec.ts`, `e2e/task-table-layout.spec.ts`, `e2e/task-wizard-validation.spec.ts`, `e2e/action-menu.spec.ts`

**Interfaces:**
- Consumes: Task 5's helpers `taskItem`, `selectTask`, `assignmentItem`.

- [ ] **Step 1: Rewrite `task-table-layout.spec.ts` as list/detail layout coverage**

Replace all 17 table-geometry assertions (`getByRole("cell")`, `closest("table")`, `thead th`, sibling `tr`) with: list items wrap rather than overflow at 390px width; selecting an item shows the detail with cost/comment inputs; the detail panel does not exceed the viewport width; the status combobox is reachable. Keep the behavioral intent (editable status, cost, comment) but express it through `selectTask`/`assignmentItem`.

- [ ] **Step 2: Rewrite `task-filter.spec.ts`'s project-tasks-tab sections**

Replace all `getByRole("row")`, caret, sibling-`tr`, `td`, and `columnheader` usages on `/app/proyectos/{id}` with `taskItem`/`selectTask`/`assignmentItem`. Keep its My Tasks and `/personas` assertions unchanged. Preserve every behavioral assertion (filter visibility, Reopen, archive/unarchive, date spawning). Remove only the history-panel pagination cases: the history panel is explicitly out of scope, and its paging behavior is already covered by the `getTaskAssignmentHistory` unit tests in `actions/tasks/tasks.test.ts`.

- [ ] **Step 3: Rewrite `task-wizard-validation.spec.ts` and `action-menu.spec.ts`**

Replace only the project-tab row-existence checks with `taskItem(...).toBeVisible()`; replace `getByRole("columnheader", { name: "Acciones" })` with an assertion that the list item exposes the action controls. Leave `/mis-tareas` and `/categorias` assertions untouched.

- [ ] **Step 4: Run the four specs**

Run: `pnpm test:e2e e2e/task-table-layout.spec.ts e2e/task-filter.spec.ts e2e/task-wizard-validation.spec.ts e2e/action-menu.spec.ts`
Expected: PASS.

---

### Task 7: Migrate mixed specs' project-tasks-tab halves

**Files:**
- Modify: `e2e/task-costs.spec.ts`, `e2e/assignment-performance-comment.spec.ts`, `e2e/task-assignments.spec.ts`, `e2e/multi-assignee.spec.ts`, `e2e/repeating-tasks.spec.ts`, `e2e/row-spacing.spec.ts`, `e2e/decimal-money.spec.ts`

**Interfaces:**
- Consumes: Task 5's helpers `taskItem`, `selectTask`, `assignmentItem`.

- [ ] **Step 1: Replace the project-tab expansion idiom**

In each file, replace the sequence `getByRole("row", { name: ... })` → caret `"Detalles de asignados"` → `xpath=following-sibling::tr` → `getByRole("textbox", { name: "Costo"|"Comentarios" })` with `selectTask(page, name)` → `assignmentItem(detail, email)` → the same cost/comment/save controls. Keep all `/mis-tareas` and `/personas` assertions untouched.

- [ ] **Step 2: Adapt the per-spec assertions**

- `task-costs`: assert task total on the list item and in both My Tasks tabs; keep the inline recost/comment assertions in the detail.
- `assignment-performance-comment`: stage cost/comment in the detail, reload with `?task=`, reopen the detail, assert the note; keep the collaborator My Tasks read.
- `task-assignments`: assert the zoned due date in the detail; keep the collaborator Active/Past reads; keep `test.use({ timezoneId })`.
- `multi-assignee`: assert per-person assignment items in the detail; keep the member-removal and unassign-last-dialog behavior; keep `test.describe.serial`.
- `repeating-tasks`: assert next-occurrence spawning through the detail item list; keep My Tasks Active/Past reads.
- `row-spacing`: replace the tasks-table row height comparison with a list-item height comparison against the expense row; keep the `/gastos` assertion as-is.
- `decimal-money`: keep the `/gastos` and `/ventas` assertions untouched; move only the task cost/total and task-edit normalization assertions to the list/detail.

- [ ] **Step 3: Run the seven specs**

Run: `pnpm test:e2e e2e/task-costs.spec.ts e2e/assignment-performance-comment.spec.ts e2e/task-assignments.spec.ts e2e/multi-assignee.spec.ts e2e/repeating-tasks.spec.ts e2e/row-spacing.spec.ts e2e/decimal-money.spec.ts`
Expected: PASS.

---

### Task 8: Migrate mixed expense specs' setup halves

**Files:**
- Modify: `e2e/expense-task-costs.spec.ts`, `e2e/expense-task-layout.spec.ts`
- Leave untouched: `e2e/backups.spec.ts`, `e2e/smoke.spec.ts`, `e2e/project-roles.spec.ts`, `e2e/project-country.spec.ts`, and every `/gastos`, `/mis-tareas`, `/ventas`, `/categorias` assertion.

**Interfaces:**
- Consumes: Task 5's helpers `taskItem`, `selectTask`, `assignmentItem`.

- [ ] **Step 1: Replace only the project-tasks-tab setup**

In both specs, replace the caret expansion and status changes performed on `/app/proyectos/{id}` with `selectTask(page, name)` and `assignmentItem(detail, email)` status changes via combobox. Do **not** change any `expenseRow` locator, `xpath=./td[3]`, `thead th`, or `table tbody tr` assertion — those still drive the Expenses table.

- [ ] **Step 2: Verify the expenses assertions are unchanged**

Confirm by diff that every line containing `expenseRow`, `/gastos`, `thead th`, or `td[3]` is byte-for-byte unchanged in both files.

- [ ] **Step 3: Run both specs**

Run: `pnpm test:e2e e2e/expense-task-costs.spec.ts e2e/expense-task-layout.spec.ts`
Expected: PASS.

---

### Task 9: Full verification

**Files:** none.

- [ ] **Step 1: Run the full verification suite**

Run: `pnpm verify`
Expected: PASS — typecheck, zero ESLint warnings, Vitest with coverage above the configured floors.

- [ ] **Step 2: Run the full E2E suite**

Run: `pnpm test:e2e`
Expected: PASS. Requires Docker for the test DB, as documented in `AGENTS.md`.

- [ ] **Step 3: Browser check**

Open the app in Chrome via `browse` and verify the desktop list and right panel, the mobile bottom sheet, deep-link reload, and inline assignment editing. Confirm no browser console errors.

---

## Amendment (2026-11-29): route-driven detail, no expanded table rows

> **As built:** Tasks 1–9 below describe the superseded `?task=` approach; the
> amendment is authoritative. Later follow-ups renamed `tasks-list.tsx` to
> `task-list.tsx` (split into `TaskList` + `TaskListItem`), moved
> `assignment-permissions.ts` to `lib/tasks/`, deleted
> `task-open-assignment-rows.tsx`, and made the table title plain text with a
> row `onClick` (not a `<Link>`).

### Task 10: Shared tasks layout and routing

**Files:**
- Create: `app/app/proyectos/[id]/(tasks)/layout.tsx`
- Create: `app/app/proyectos/[id]/(tasks)/tasks/[taskId]/page.tsx`
- Create: `app/app/proyectos/[id]/(tasks)/@modal/default.tsx`
- Create: `app/app/proyectos/[id]/(tasks)/@modal/(.)tasks/[taskId]/page.tsx`
- Modify: `app/app/proyectos/[id]/page.tsx` (move into the route group / re-export)
- Modify: `components/projects/project-view.tsx` (prefix match for the tasks tab)
- Delete (via removal): `lib/tasks/selection.ts`, `lib/tasks/selection.test.ts`, `components/projects/tasks/use-task-detail-selection.ts`

**Interfaces:** the `(tasks)` layout consumes `getTasks({projectId})`, mounts `ProjectTasksProvider`, and renders `children` plus the `modal` slot as siblings — `ProjectView` stays in the parent layout and gets no modal prop (only the prefix-match fix). The full route page renders `TasksCard` plus `<TaskDetailRoute taskId>` once each; the intercepted page renders only `<TaskDetailRoute taskId>`. A shared `TaskDetailRoute` accepts `{ taskId: string }`.

**Steps:** scaffold the route group and slot, place the provider in the group layout, add the full detail route and the intercepted route, remove the query-param helpers, update tab highlighting, verify with `pnpm typecheck` and a direct-load browser check.

### Task 11: Table index and div/link list

**Files:**
- Modify: `components/projects/tasks/tasks-table.tsx`, `components/projects/tasks/task-list.tsx`, `components/projects/tasks/task-list-item.tsx`, `components/projects/tasks/tasks-card.tsx`

**Steps:** remove expansion state/caret/history rows from `TasksTable`; convert the list to `div` rows (later split into `TaskList`/`TaskListItem`) with a `Link` per task; remove selection callbacks and `?task=` effects from `TasksCard`; keep FAB, filter, actions and badges. Verify with typecheck/lint.

### Task 12: E2E route migration

**Files:** modify `e2e/helpers/task-list.ts`, `e2e/task-list.spec.ts`, and the 13 desktop specs.

**Steps:** switch helpers from `listitem` to links; rewrite URL assertions to paths and add direct-load/back cases; migrate caret-expansion cases in the desktop specs to opening the route-driven side panel; keep `/gastos` assertions unchanged. Run `pnpm test:e2e`.

### Task 13: Full verification

Run `pnpm verify` and `pnpm test:e2e`, browser-check desktop and mobile, and report.
