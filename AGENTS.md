# Agent Development Guide

## Build & Development Commands

Use Node 24 (the Docker images' version). React Router 8, Vite 8 and ESLint 10 need at least Node 22.22 / 20.19.

**Backend (eb-backend):**

- `yarn install` - Install dependencies (Yarn 4.1.0)
- `yarn start` - Run dev server with nodemon (watches .js, .sql, .json, .env); the Docker image runs `node index.js` instead
- `yarn lint` - Run ESLint (exits on warnings)
- `yarn test` - Unit tests (`node --test`, files in `test/*.test.js`; well under a second)
- `MYSQL_DATABASE=<new name> node scripts/demoData.js` - Fill an empty database with just over a year of realistic data up to today, for the dev site (refuses a database that has transactions; no user, so register afterwards)
- `node scripts/samplePortfolio.js` - Re-record the sample budget's Portfolio (`eb-frontend/src/SampleBudget/portfolio.json`) against a throwaway MariaDB, never the dev database; the commands are in [sample-budget.md](docs/code/sample-budget.md)

**Frontend (eb-frontend):**

- `yarn install` - Install dependencies (Yarn 4.1.1)
- `yarn dev` - Run Vite dev server with HMR debugging
- `yarn build` - Production build with Vite
- `yarn lint` - Run ESLint (exits on warnings)
- `yarn test` - Unit tests (Vitest, `src/**/*.test.js` beside the module; under a second). `yarn test:watch` re-runs them on save

**End-to-end tests (tests):** Playwright; needs Docker

- `yarn install` then `yarn playwright install chromium` - One-time setup
- `yarn test` - Start a throwaway MariaDB, the backend and the Vite dev server, then run every test (the full suite, before a push)
- `yarn test:api` - Only the API's rules over HTTP (`specs/api.spec.js`, `TEST_API=1`): the database, the backend and sign-in, but no page per test; about half a minute, nearly all of it start-up
- `yarn test:quick` - Everything except the layout checks of the four non-baseline devices (`TEST_QUICK=1`: layout runs on cover, inner and desktop only); for day-to-day work
- `TEST_TAGS=@transactions yarn test` - Only the tests tagged for one page (see "End-to-End Tests"); `TEST_WORKERS=2` limits the parallel workers
- `yarn test:preview` - Same tests against the production build (`vite build` + `vite preview`); run it after build-tooling or bundling changes
- `yarn test:update` - Re-record screenshots and ARIA snapshots after an intentional UI change
- `yarn report` - Open the HTML report (traces and screenshots for failures)

## Maintainability first

Maintainable code is the top priority, ahead of cleverness, generality and
small speed-ups. Prefer the plainest code that does the job:

- Build what the task needs, not what a future task might. No options,
  parameters, layers or abstractions without a second user today.
- Reuse the existing helpers and patterns (listed below) before adding new
  ones; a new pattern needs a reason another developer would agree with.
- Keep modules small and single-purpose, with a short comment at the top
  saying what the module is for and how a page uses it.
- Prefer a little repetition to an indirection that has to be traced to
  understand a page.
- Lean on the library most people use for a job (a protocol, auth, a UI
  component, an API client) instead of writing our own. A custom solution
  needs proof first: say what the common library can't do here, and show it.
- No new dependency without asking.
- When a plan doesn't fit the code, stop and say so instead of working
  around it.

## Easy to use, and fun

It doesn't matter how great a feature is or how useful: if it's hard to use,
no one will use it. A feature isn't done until a first-time user can find it,
understand it and enjoy it.

- **First use is the feature.** A new feature comes with how someone meets
  it: the getting-started checklist, a tour, an empty page that says what to
  do next. Not a manual.
- **A tour does one of two things:** it sets something up *with* the user
  (it waits while they type their first account, then moves on by itself),
  or it demos the feature on the sample budget and then asks whether they
  want it now or later. A tour that only points at buttons isn't enough.
- **Waiting is visible.** When a tour waits for the user, it says so ("Your
  turn") and moves on by itself when it's done; the user never has to guess
  why Next is missing.
- **Don't cover what comes next.** A popover sits beside its target, not
  over the field the user needs after it (check every stop on the cover,
  inner and desktop screens).
- **Tone:** short, warm and a little playful, in the second person; an emoji
  now and then. Upbeat but never fake or gushing, and never jargon the
  general public doesn't know (say "their own account", not "their own
  passkey", outside the passkey settings themselves).
- **Small delights are welcome** (an animation that crosses a step off, a
  tick when something saves) when they're quick, respect
  `prefers-reduced-motion`, and don't slow anyone down. Anything flashier,
  ask first.

## Working with agents

The usual way work gets done here: one agent (the orchestrator) talks with
the user, plans, hands the pieces to subagents, reviews and merges their
work, and runs the full test suite once at the end. This section is enough
to pick that up in a new session.

**The user and how they like to work.**

- One developer owns the app and uses it daily as an installed PWA on a
  Galaxy Z Fold 7 (cover screen 480×1120, inner screen 875×971) and a
  desktop (about 1986×1127 up to 2560×1600), all Chromium. Those are the
  `cover`, `inner` and `desktop` test devices, and the screens a change
  must look right on.
- They decide; the orchestrator recommends. Questions come up front with a
  recommended answer first, as a choice (not a wall of text), and only the
  ones whose answer changes the work. Settle the rest with sensible
  defaults and say which.
- A plan with the effort comes before any work, then the user says go. After
  that they want the work done without check-ins per agent: report once
  at the end, unless a plan needs their decisions or something doesn't fit.
- Maintainable, plain code matters more than anything clever (see
  "Maintainability first"). Keep subagents on a tight leash: say what is out
  of scope, forbid options and abstractions nothing uses yet, and review
  each phase.
- Commit freely on local `dev`; never push without the user's OK in that
  conversation ("Push to dev"). `master` (prod) is pushed only when they ask.
- Plans and write-ups are markdown files in the repo (`docs/plans/`), never
  a Claude Doc or other outside document, so they are versioned with the
  code.
- A bug found along the way that isn't part of the change goes in
  `KNOWN_ISSUES.md`, not into the change.
- Before calling something a bug from a test alone, find its cause in the
  code. Playwright is faster than a person (a debounced input, a click
  during an animation), and a timing artifact reported as a bug wastes the
  user's time. When it's visible in the app, ask them to try it; they're
  happy to.

**Starting a session.**

- Read `docs/status.md` (the board) and `KNOWN_ISSUES.md`.
- Check `git branch --show-current`, `git status` and
  `git log --oneline origin/dev..dev`. The user may have switched the main
  checkout to another branch (a prototype) since the last session, and
  local `dev` may hold unpushed work.
- `git worktree list`: a worktree left under `.claude/worktrees/` is an
  agent's unmerged or paused work; ask before removing it.

**Planning (orchestrator, with the user).**

- Start from the status board. Ask the questions that change the work, then
  propose the split into pieces, which agent does which (model) and the
  effort, and wait for a go.
- Large or security-sensitive work (auth, migrations, anything over about
  a day) starts with a plan: the subagent writes `docs/plans/<name>.md`
  (screens, API, migrations, security, tests, effort per phase, open
  questions) and stops. The orchestrator reads it, takes the open questions
  to the user, and sends the answers to the same subagent, which keeps its
  context, to build it phase by phase.
- Small things (a helper, a label, a few files) the orchestrator does
  itself, while the subagents run: a new agent starts from nothing and
  reads this file, so it pays only for real work.
- When work starts, add a line under "In progress" in `docs/status.md`.

**Subagents.**

- Start each one with the Agent tool: `isolation: "worktree"` (its own git
  worktree under `.claude/worktrees/`, ignored by git, on a branch off
  `dev`) and `run_in_background: true`. One subagent per independent piece;
  two never touch the same files.
- The cheapest model that can do the job:
  - **Haiku:** mechanical work: running tagged e2e tests and re-recording
    screenshots, reading logs, renames, moving text.
  - **Sonnet:** contained UI work that follows an existing pattern.
  - **Opus:** plans, security, design-heavy or cross-cutting work, and the
    orchestrator's reviews.
  We're trying smaller models on more of the work: record what happened
  in [docs/agents-log.md](docs/agents-log.md) (what worked, what went
  wrong and why), and choose from that evidence.
- A follow-up on an agent's work goes to the same agent (`SendMessage`),
  which keeps its context, not to a new one.
- A worktree has no `node_modules`: the subagent runs `yarn install` in the
  packages it tests (or links the main checkout's and removes the link
  before committing).
- Every brief says:
  - read this file first, and the area guides the task touches (name
    them; see "Area guides");
  - what done looks like, and the files and existing examples to follow;
  - the decisions already made, and what is out of scope;
  - the rules below;
  - what to report.
- **Rules for subagents:**
  - Run `yarn lint` and `yarn test` (unit tests) in the packages you
    touch, then the e2e tests tagged for the pages you changed, on the
    port offset the brief gives you (each agent its own: 10, 20, 30, ...):
    `DOCKER_CONTEXT=desktop-linux TEST_PORT_OFFSET=<n> TEST_WORKERS=2 TEST_TAGS=<tags> yarn test`
    in `tests` (Docker Desktop must be running:
    `systemctl --user start docker-desktop`). Fix your own failures. Never
    the full suite: the orchestrator runs it once at the end.
  - Re-record a screenshot only after looking at it: make side-by-side
    images (expected | actual | diff) of every failing screenshot
    (`python3 tests/scripts/side-by-side.py tests/test-results-<n> <outdir>`), sort
    them into "fonts or small shifts" and "something else", re-record only
    the first group (`--update-snapshots=changed`), and put the image paths
    and both groups in your report.
  - Don't start dev servers.
  - Don't write `while pgrep -f …` / `until ! pgrep -f …` wait loops (they
    match themselves and never end); run a command in the foreground or in
    the background and wait for it to finish.
  - Commit on your branch, one commit per phase. Don't push, merge or bump
    the version.
  - Leave `docs/status.md` and `KNOWN_ISSUES.md` to the orchestrator.
    Update the area guide (`docs/code/`) for what you change, and this
    file only for a rule that applies everywhere.
  - Note unrelated bugs you find in your report; don't fix them in this
    change.
  - If the code doesn't fit the brief, stop and report.
- **The report** is short: the branch and its commits; the files and
  migrations; the tags run and their result; the screenshots re-recorded
  and their side-by-side images; what could not be done or verified. No
  pasted logs or test output.
- The orchestrator waits for each subagent's completion notice instead of
  polling, and treats the report as a claim to check, not as proof.

**Review and merge (orchestrator).**

- Read each diff before merging: `git diff --stat dev...<branch>` first,
  then the files that matter, most carefully where it touches auth, data
  or migrations. Look at the side-by-side images of re-recorded
  screenshots, closely only the "something else" group. Merge with
  `git merge --no-ff <branch>`.
- Don't trust, verify, most of all a Sonnet or Haiku agent's UI work.
  Judge a changed screen by putting the old baseline
  (`git show dev:<png>`) beside the new one, not by the new one alone. A
  redesign that reads worse than before is a regression, even when every
  test passes. Anything a report calls "a first pass" or "needs a look"
  goes to the user before merging. A brief for UI work names the look to
  keep (the existing pattern) as well as what changes.
- If the main checkout is on another branch, work in a temporary worktree of
  `dev` (`git worktree add <scratch dir> dev`, commit there, then
  `git worktree remove`): a branch held by one worktree can't be checked out
  in another, and the user's checkout stays as they left it.
- After merging: `yarn install`, `yarn lint` and the unit tests in both
  packages. Add the tests the agent left out (often a phone-width or
  interaction test). Don't rerun the tags an agent already ran unless
  merged pieces touch the same pages: the full suite checks them
  together.
- **Seeing a change in a browser:** the dev database is the user's real
  development data, and signing in needs their passkey, which an agent
  can't use. So check through the e2e setup instead (its own MariaDB,
  seed data and test passkey): write or extend a test, and read the
  screenshots it records (`tests/test-results/**/*-actual.png`, or the
  baseline a new `toHaveScreenshot` writes). The cover-screen
  `screens-cover` project shows the phone layout.
- **Then one full suite:**
  `DOCKER_CONTEXT=desktop-linux TEST_PORT_OFFSET=50 TEST_WORKERS=4 yarn test`
  in `tests`, in the background (about half an hour); wait for its notice
  instead of polling. A failed
  read-only project stops `interactions` from running, so fix those first
  and rerun.
  - Look at every changed screenshot before re-recording it
    (`yarn test:update`), through side-by-side images (a Haiku agent can
    make them and sort them, as above). A diff can be a real bug: an error message showing
    in a new screen, for example.
  - Fix what it finds, and rerun the affected tags until all pass.
- **Finish:** in the last commit, update `docs/status.md` (and move a shipped
  plan to `features/`) and bump the version (see "Code Quality"). Remove
  each agent's worktree and branch: check with
  `git merge-base --is-ancestor <branch> dev`, then `git worktree remove`
  and `git branch -D`. Check `ps` for leftover processes.

**Reporting and deploying.**

- The final report to the user says what changed, what was verified and
  how, and what was not. It also lists what only they can do: set a new
  backend variable in the Portainer stacks (see "Environment Variables"),
  check something by hand on a real device or browser (passkey prompts,
  autofill, clipboard, the Fold), and retake `docs/user/images/`
  screenshots.
- On the user's OK, `git push origin dev`, then
  `gh run watch <id> --exit-status` (the newest run from
  `gh run list --branch dev --limit 1`). The workflow runs lint, the unit
  tests and the API tests (`tests.yml`) and then calls Portainer's webhook, so
  a failing test stops the deploy; Portainer then rebuilds the stack, which takes a few minutes. An
  instant 502 from the webhook means Portainer itself is down: ask the user
  to start it. The new version shows in the sidebar of the dev site.

## Area guides

How each part of the app works now is in `docs/code/`, one file per area. Read the guides your task touches, not all of them: the brief names them, and a mention elsewhere of a section in quotes ("Undo and redo", "Portfolio") means the guide below. Update a guide in the same commit as a change to its area.

| Guide | Read it when the task touches |
| ----- | ----------------------------- |
| [got-paid.md](docs/code/got-paid.md) | Got Paid, monthly budgets, Extra transfers, dates sent from the browser |
| [getting-started.md](docs/code/getting-started.md) | The getting-started checklist, starter sets, setup progress |
| [budget-formulas.md](docs/code/budget-formulas.md) | Budget Config: formulas, dependents, row order, the phone dialog |
| [bill-calendar.md](docs/code/bill-calendar.md) | The bill calendar: what counts as a bill, what its envelope holds, MUI's calendar; the suggested transactions it builds on |
| [spending.md](docs/code/spending.md) | The Spending page: what counts, the ranges, going from groups to transactions |
| [portfolio.md](docs/code/portfolio.md) | The Portfolio: ledger, prices, splits, holdings, activity grid, funding envelope, Net Worth link |
| [loans.md](docs/code/loans.md) | Loans on Net Worth: the worked-out balance, its set-up, checks |
| [assistant.md](docs/code/assistant.md) | The budget assistant: tools, approval, undo, views and charts, web search, memory, images, providers |
| [mcp.md](docs/code/mcp.md) | The MCP server and its OAuth |
| [data-grid-features.md](docs/code/data-grid-features.md) | Grid charts, bulk delete, fill handle and paste, list view on phones, layout by the page's width |
| [csv-import.md](docs/code/csv-import.md) | Importing a bank's CSV file; anything that writes transactions (older ones correct the starting balance) |
| [undo.md](docs/code/undo.md) | Undo and redo: resources, step kinds, adding a page |
| [auth.md](docs/code/auth.md) | Passkeys, sign-in, registration, setup code, users and one-time links |
| [settings.md](docs/code/settings.md) | Settings' sections and navigation |
| [user-colours.md](docs/code/user-colours.md) | Each user's accent, panels and top bar |
| [saved-layouts.md](docs/code/saved-layouts.md) | Tables and charts remembering their layout |
| [privacy-mode.md](docs/code/privacy-mode.md) | Hiding amounts |
| [sample-budget.md](docs/code/sample-budget.md) | The sample budget: its mode and banner, what keeps it from the server, the household, its answers and writes, re-recording its Portfolio |
| [store-app.md](docs/code/store-app.md) | The Android and iPhone app (`store-app/`) and what it agrees on with the site |
| [feedback.md](docs/code/feedback.md) | Send feedback: the form, the private GitHub issues, its key |
| [usage.md](docs/code/usage.md) | Usage analytics on the hosted households: what is counted, where it is kept, the admin page's activity, what the assistant costs, the errors people get, the limits they run into |
| [self-hosting.md](docs/code/self-hosting.md) | Install, Tailscale, images, update notice and Update now, the new-version snackbar, backups and restore, device copies, server unreachable, health checks |

Rules from the guides that apply everywhere:

- **Money on screen** goes through `formatMoney` / `formatMoneyNoCents`, `MoneyCell` in a grid and `moneyAxisFormatter` on a chart axis, so privacy mode hides it ([privacy-mode.md](docs/code/privacy-mode.md)).
- **A grid that edits rows** records undo steps with `useUndoGrid` and keeps its own rows (`useState(loaderRows)`), not the loader's ([undo.md](docs/code/undo.md)).
- **A table the assistant can change** has an undo resource, and a new write tool is wrapped with `recorded` ([assistant.md](docs/code/assistant.md)).
- **A new grid page on phones** uses list view and a `RowEditDialog` ([data-grid-features.md](docs/code/data-grid-features.md)).
- **A new Settings section** also needs a line in the assistant's `SETTINGS_SECTIONS` ([settings.md](docs/code/settings.md)).

## Code Style Guidelines

### Import Style

**Backend (CommonJS):** `const { asyncHandler } = require("../Middleware");` - destructuring for local modules, require for third-party
**Frontend (ES Modules):** `import { GridActionsCellItem } from "#mui-x/dataGrid";` - named imports, group external then local. Import Data Grid, Date Picker, Charts and calendar pieces through `#mui-x/dataGrid`, `#mui-x/datePickers`, `#mui-x/charts` and `#mui-x/scheduler` (see "MUI X plan" under DataGrid), never from `@mui/x-*` directly

### Naming Conventions

- **Variables/Functions**: `camelCase` - `getTransactions`, `tableData`
- **Components**: `PascalCase` - `Dashboard`, `MonthSelector`
- **Constants**: `UPPER_SNAKE_CASE` - `schemaVersion`, `tableName`
- **Files**: Backend: `PascalCase.route.js`, `lowercase.queries.js`; Frontend: `PascalCase.jsx`, `camelCase.js`

### Formatting

- ESLint enforces style with `--max-warnings 0` (no warnings allowed)
- ESLint 10 flat config in each package's `eslint.config.js`
- Backend: `@eslint/js` recommended, `no-unused-vars` (prefix unused args and caught errors with `_`)
- Frontend: `@eslint/js` recommended + `@eslint-react/eslint-plugin` + `eslint-plugin-react-hooks` 7 (official hooks rules; `@eslint-react`'s duplicates are turned off) + `eslint-plugin-react-refresh`. `@eslint-react` needs `typescript` installed, pinned to 6.x because TypeScript 7 changed the JS API it uses
- Unused `eslint-disable` comments are errors; give each one a `-- reason`
- Console (frontend only): only `console.warn` and `console.error` allowed; the backend has no `no-console` rule
- Arrow functions preferred for callbacks

### Type Handling

- No TypeScript; use JSDoc for backend documentation
- React types inferred from props
- Date/Time: use Luxon (Backend: `luxon`, Frontend: `@mui/x-date-pickers` with `AdapterLuxon`)
- Database: MySQL with `decimalNumbers: true` for precise decimals

### Error Handling

**Backend:** Always wrap async routes with `asyncHandler`; throw `ApiError(status, message)` for validation errors

```javascript
router.get(
  "/",
  asyncHandler(async (req, res) => {
    /* ... */
  }),
);
if (isNaN(id)) throw new ApiError(400, "Invalid ID");
```

**Frontend:** Use `fetchWrapper` for all API calls; catches and throws `ApiError` automatically (a server that can't be reached is `ApiError` with `errorCode: "unreachable"`; see "When the server can't be reached")

```javascript
const response = await fetchWrapper({
  method: "POST",
  url: "transaction",
  body: { id },
});
```

### React Patterns

- Functional components with hooks only (no class components)
- `useState` for local state, `useLoaderData` for route data
- Routing is React Router 8 data mode: import hooks and components from `react-router` (`react-router-dom` no longer exists) and `RouterProvider` from `react-router/dom`; top-level routes set `HydrateFallback` for the initial load, and every route with a `lazy` needs one of its own, or a page whose code fails to load is blank instead of showing its `errorElement`
- `useEffect` for side effects (include dependency array)
- `useRef` for DataGrid API refs and non-rendering values
- Minimal `StateContext` for global UI state only; read it with React 19's `use(StateContext)` and render `<StateContext value={...}>` as the provider
- Docked drawers (the sidebar, the Accounts panel, the assistant's drawer) start below the top bar: `MainTheme.js`'s `MuiDrawer` `docked` override gives their paper `top: 64` and the rest of the height (they dock from 600px wide, where the top bar is 64px), so they have no `<Toolbar />` spacer of their own; a temporary (modal) drawer still does. The top bar is a little see-through (its colour at 75%, the page blurred behind it with `backdropFilter`), and a panel behind it showed its edge
- Light and dark: `Theme/MainTheme.js` builds the app's theme with Material UI's `colorSchemes` (light and dark): `makeAppTheme(choices)` for a user's colours (below), and the default export `appTheme` (Material UI green 800, Open Envelopes' colour) for what shows before anyone is known. `MainLayout` gives `<ThemeProvider theme={...} noSsr>` the user's theme, `LoadingSpinner` the browser's copy of it. Render `Theme/AppCssBaseline.jsx` (not `CssBaseline` alone) inside each `ThemeProvider`: it sets the page's CSS `color-scheme` from `theme.palette.mode`, so the browser's own scroll bars and form controls follow the mode chosen in the app (CssBaseline's `enableColorScheme` follows the system's setting without CSS variables); the theme sets no scroll bar colours. Read or change the mode with `useColorScheme()` (`mode` is `system`, `light` or `dark`; Material UI keeps it in `localStorage`): Settings > Display has the choice, the account menu a toggle. Don't keep the mode in React state
- `MainLayout`'s `<main>` clips sideways overflow (`overflowX: "clip"`, `minWidth: 0`) rather than scrolling (`overflow: auto` made it a scroll container that never scrolled, since the document does, so nothing in a page could stick); `position: sticky` in a page sticks under the top bar with `top: { xs: 56, sm: 64 }`, within its parent (Settings' section list, Budget Config's To Allocate strip)
- Cleanup in useEffect return (e.g., SSE listeners)

### Backend Routes & Queries

**Routes:** `router.route("/resource").get(asyncHandler(...))` pattern; always validate inputs before queries
**Queries:** Functions in `db/queries/` use `querySql()`, `tableInsert()`, `tableUpdate()`, `tableDelete()` from `db/db.js`; validate and throw `ApiError`
**Request bodies:** never hand `req.body` to `tableInsert()`/`tableUpdate()`. Each query module has a column map and a `<thing>FromBody(body, isNew)` (e.g. `transactionFromBody` in `Transaction.queries.js`) built on `pickColumns(body, columns, { required })` from `utils/pickColumns.js`, and the route passes its result on. It keeps the listed columns, checks each value (`id`, `date`, `amount(digits)`, `flag`, `text(max)`, `integer(min, max)`, `nullable(check)`), drops every other key (so pages may send grid-only fields) and answers 400 for a bad or missing value. Add a new column to its map or clients can't set it. `tableUpdate()` answers 400 for an update with nothing to set or for an ID that doesn't exist. `errorHandler` only sends the message of an `ApiError` or a 4xx; other errors answer "Internal server error", and duplicate-key and foreign-key errors become a 400 with a plain message

### SSE (Server-Sent Events)

- Backend: `tableInsert()`, `tableUpdate()`, and `tableDelete()` in `db/db.js` emit events automatically via `sendEvent(event, triggeringSessionID)`, where `event` is `{ type, table, data }`. Routes pass `req.eventSourceID` through to query functions rather than calling `sendEvent` directly (the parameter keeps its old name; it is the ID of the tab that made the change)
- The stream sends a `: ping` comment on connect and every 30 seconds (`Routes/Events.route.js`): a proxy closes a quiet stream (SWAG after 240 seconds), and the page clears its undo history whenever the stream reopens
- Frontend: Use `useSSEvents(tableApiRef, tableName, entityIdField, { isRemoved, fetchRow, toRow })` for DataGrid auto-updates. It merges insert and update events and removes the row for a `delete` event (a row in edit mode leaves edit mode first). Pass `entityIdField` (e.g. `"transactionID"`) for every grid: it matches incoming rows to existing ones and keeps their `gridRowID`. For soft deletes (Settings accounts and vendors), `isRemoved(eventData)` says an update means the row is gone, and `fetchRow(id)` supplies the full row when an update arrives for a row the grid doesn't hold (another session's undo bringing it back), since that event is only a partial row; `toRow(data)` turns an event's data into the grid's row shape for a grid whose row IDs or field names differ from the table's (Settings > Accounts, two tables in one grid)
- `MainLayout` owns the `EventSource` on `/api/events`; events skip the triggering tab to avoid echo (tabs of one browser share a session, so a session ID can't tell them apart), and received events trigger one router revalidation per burst (200 ms after the last event; grids apply each event at once through `useSSEvents`). The tab ID is a `crypto.randomUUID()` per page load (`src/utils/tabId.js`): `fetchWrapper` sends it as the `x-tab-id` header and the `EventSource` as `?tabId=`. `Middleware/eventSource.js` (mounted before the routes) sets `req.eventSourceID` to the header if it is a string of at most 64 characters, else `req.sessionID`; the events route stores the query value (same validation, same fallback) per client, and `sendEvent` skips the client whose ID matches. The value is client-supplied: use it only for echo-skipping. Events from `tableInsert`/`tableUpdate`/`tableDelete` are sent as soon as they run, except when given a `transactionWrapper` connection: those wait for the commit and are dropped on a rollback

### DataGrid

- Current UI dependencies are Material UI 9.5.0 and MUI X 9.17.0 (confirm `package.json` and `yarn.lock` before applying version-specific guidance). All `@mui/x-*` packages must resolve to the same version (check `yarn why @mui/x-internals`); two copies of the grid break its context, so bump them together.
- **Staying on these versions (decided 2026-12-02):** leave the Material UI and MUI X packages as they are unless the user asks for a change; don't bump them as part of dependency or security clean-ups. `src/MuiX/license.js` imports `LicenseInfo` from `@mui/x-license`, at the same version as the other `@mui/x-*` packages (it replaced the deprecated `@mui/x-license-pro` on 2026-12-10).
- **MUI X plan:** the app uses MUI X Premium (Data Grid Premium, Date Pickers Pro and Charts Premium) only. Community support was removed; the `mui-x-community` branch keeps the last version where the app could switch to the free packages (`VITE_MUI_X_PLAN`, `yarn test:community`, `-community` baselines), so start from it if the app ever has to go back. Use Premium-only features (formulas, aggregation, row grouping, list view, `ChartsDataProviderPremium`, ...) directly.
  - `vite.config.js` aliases `#mui-x` to `src/MuiX/` (`dataGrid.js`, `datePickers.js`, `charts.js`, `scheduler.js`, `gridBulkEdit.js`, `license.js`). Import everything from those modules (`import { useGridApiRef } from "#mui-x/dataGrid"`), never from `@mui/x-*` directly; each re-exports its whole package.
  - Premium's `DataGrid` export is a stub that throws; `#mui-x/dataGrid` exports `DataGridPremium` under the name `DataGrid`, which `StripedDataGrid` renders.
  - Pro and Premium grids do not paginate unless given `pagination`; `StripedDataGrid` passes it so every grid keeps its footer. Keep passing it, and the existing `autoPageSize` usages, as they are.
  - The app keeps Premium's default UI for now: a pivot button and an Excel entry in the export menu on the default toolbar (only the Dashboard grid uses it; grids with their own `slots.toolbar` are unchanged; MUI's undo and redo are off, see "Undo and redo"), draggable column headers, and extra column menu items (pinning, row grouping, aggregation, pivot).
  - **License key:** set `VITE_MUI_LICENSE_KEY` (in `eb-frontend/.env`, never committed) and `src/MuiX/license.js` calls `LicenseInfo.setLicenseKey()` before the first render. Without a key Premium still works, but the grid shows a watermark and the console gets a `console.error` ("MUI X: Missing license key").
  - In development the license check also sends an anonymous telemetry event to `x-telemetry.mui.com`; opt out with `muiXTelemetrySettings.disableTelemetry()` (exported by `@mui/x-license`) or `globalThis.__MUI_X_TELEMETRY_DISABLED__ = true`. The e2e fixture sets the global.
  - The Premium build adds about 1.3 MB of JavaScript, mostly `exceljs`, which is only fetched for Excel export but is still precached by the service worker.
- Use MUI X Data Grid v9 with custom columns from `Components/CustomColumns/`
- Custom edit cells in `Components/CustomEditCells/`
- Use `StripedDataGrid` wrapper for striped rows. Row colours are two layers (`Components/StripedDataGrid/rowColours.js`, plan in `docs/features/row-highlighting.md`): a tint for what the row is (`--row-tint`, the background colour) and a see-through shade on top for the stripe, hover (pointer screens only) and selection (`--row-shade`, a `background-image`), so hover shows on any tinted row. Plain rows are shaded in the accent colour and tinted ones (class `tinted`) in black or white, since the accent over a tint muddies it. A page says what its rows are with `getRowTint(row)`, returning a key of `ROW_TINTS` (`success`, `warning`, `heading`, which is also bold) or nothing; Transactions tints pending rows, the Dashboard and Budget Config their group headings, and a row added since the page loaded (`newRow` set) is `success` unless the page says otherwise. A new kind of row is a line in `ROW_TINTS`. Pinned rows (the Portfolio's total, Transactions' rows held at the top) and pinned columns' cells keep MUI's opaque background with the tint and shade over it, and a row being edited keeps MUI's edit background on its cells. Escape on a row added in the grid and never saved (`newRow: true`, the convention of every grid that adds rows) removes it. Its box is the window's height less the top bar and MainLayout's padding and less `var(--page-header, 0px)`, which a frame that puts a title above its page sets (Settings, `Layout/SettingsLayout.jsx`: its titles have fixed heights), so the page doesn't scroll by that much (checked by the "fits the window" tests in `responsive-layout.spec.js`); its optional `height` replaces it (Transactions passes `"100%"` while its chart is open). Its optional `width` is the table's least width: wider columns widen it, and a narrower page shrinks it (`maxWidth: 100%`); without it the box is as wide as the columns. Settings' Budget Config, Accounts and Vendors pass `SETTINGS_TABLE_WIDTH` (`Pages/Settings/settingsTableWidth.js`, Budget Config's columns, the widest), so they line up, and Accounts and Vendors stretch their name column (layout test "Settings' tables have the same width")
- Auto-update via `useSSEvents` hook with `tableApiRef.current.updateRows()`
- Pass `showToolbar` whenever a grid should display its toolbar, including when providing a custom `slots.toolbar`.
- Compose custom toolbars with X `Toolbar` and `ToolbarButton`; use `ToolbarButton` for toolbar actions so keyboard roving focus works. When rendering a Material `Button`, spread the render props and call its supplied `onClick` before the action handler.
- Use the `QuickFilter`, `QuickFilterTrigger`, `QuickFilterControl`, and `QuickFilterClear` components instead of deprecated `GridToolbarQuickFilter`. Keep filters collapsed by default when matching the compact search-icon control. Give the trigger, input, and clear button accessible names.
- When customizing `QuickFilterControl`, render Material `TextField` through its `render` prop and map the control ref to `inputRef`; putting the ref on the TextField root does not focus the input. Forward Quick Filter `slotProps` and put the input's accessible name in `slotProps.htmlInput`.
- Use `ExportCsv` for CSV export. The default toolbar has no density selector (removed in MUI X v8); for a custom density control, use the grid's `density` value with a controlled selection component.
- `getActions` is deprecated (since MUI X 8.19). Define action columns with `renderCell` and wrap `GridActionsCellItem` children in `GridActionsCell`. Since v9, visible action items are plain buttons (role `button`), so their labels are part of the row's accessible name; only the "more" popup uses `menu`/`menuitem`.
- Since v9 the column header row has its own `rowgroup`; to find the first data row, filter rows that contain a `gridcell`.
- Keep non-primitive Data Grid props stable. In particular, define static `columns` outside the component or memoize dynamic definitions with stable dependencies; recreating columns can cause unnecessary renders and reset column widths or order. Keep `slots` and `initialState` stable where practical.
- `@mui/material/Grid` is the current Grid API: use `size={{ xs: 12, lg: 3 }}` rather than legacy `item xs={12} lg={3}`. Put layout styling such as `gap`, `alignItems`, and `maxWidth` in `sx`. Grid no longer accepts `direction="column"` (v9); stack vertically with `Stack`. Import `GridLegacy` only when maintaining an intentional legacy layout.
- Charts from the grid, row selection and bulk delete, the fill handle and paste, and list view on phones (with `usePageMediaQuery`, layout by the page's width): [docs/code/data-grid-features.md](docs/code/data-grid-features.md).
- References: [Toolbar](https://mui.com/x/react-data-grid/components/toolbar/), [Quick Filter](https://mui.com/x/react-data-grid/components/quick-filter/), [Data Grid performance](https://mui.com/x/react-data-grid/performance/), [v9 migration](https://mui.com/x/migration/migration-data-grid-v8/), [Grid migration](https://v7.mui.com/material-ui/migration/upgrade-to-grid-v2/).

### MUI X Charts

- Import charts from `#mui-x/charts` (see "MUI X plan" under DataGrid). On Premium it re-exports `@mui/x-charts-premium` plus the Community exports its entry point leaves out (`ChartsWrapper`, `ChartsContainer`, ...). `@mui/x-charts-premium` includes everything in `@mui/x-charts-pro`, but is not a strict superset of either entry point. Premium also keeps the Community `ChartsDataProvider`: `ChartsDataProviderPremium` drops the keyboard navigation plugin from its defaults, which removes the chart's `status` region and keyboard focus. Use it by name, and check keyboard navigation, where a chart needs Premium features.
- Use the `Charts*` component names (`ChartsContainer`, `ChartsDataProvider`); the old `Chart*` names were removed in v9. Use `ChartsContainer` when all children are SVG chart elements.
- Since v9 the chart SVG is `aria-hidden` (a `status` region handles keyboard navigation), line series' legend items show their mark shape, and the tooltip renders inside the chart container.
- `ChartsLegend` is an HTML component. When a chart includes a legend, compose `ChartsDataProvider`, `ChartsWrapper`, `ChartsLegend`, and `ChartsSurface`, keeping the legend inside the provider but outside the SVG surface. Use `ChartsWrapper`'s `legendPosition`, `legendDirection`, and `hideLegend` for layout; `hideLegend` only changes the layout, so also stop rendering `ChartsLegend` to hide it.
- `ChartsLegend.direction` accepts `"horizontal"` or `"vertical"`; it is not a CSS `flex-direction` value. Long horizontal legends can consume the chart's drawing width, so check the SVG's rendered dimensions.
- **Net Worth chart's dragged span:** the Community `ChartsDataProvider` takes `brushConfig={{ enabled: true }}` (the brush plugin is a default one), so keyboard navigation stays. `Pages/NetWorth/NetWorthBrush.jsx` (inside `ChartsSurface` after `ChartsBrushOverlay`) shows the Portfolio's dashed ends and change over a band axis: `netWorthSpan.js` (`monthIndexAt`, `spanChange`, unit-tested) maps a pixel to a month and takes the `net` difference; a month with no `net` moves its end inward to the nearest one that has it. While the legend hides some items, the span measures the items still shown (`visibleMonths`: their sum replaces `net`); with every item shown, or only the Net line, it measures Net.
- A responsive chart needs a parent with intrinsic dimensions; otherwise provide `width` and `height`. Treat MUI's missing chart width/height console errors as layout defects, not harmless warnings.
- References: [Charts composition](https://mui.com/x/react-charts/composition/), [v9 migration](https://mui.com/x/migration/migration-charts-v8/).

### Material UI 9 Components, Text Fields and Slots

- Material UI 9 removed system props. Styling props such as `mt`, `p`, `display`, `alignItems`, `justifyContent`, `maxWidth` or `fontWeight` must go in `sx` on `Box`, `Stack`, `Typography`, `Grid`, `Link` and `DialogContentText`; otherwise they reach the DOM (React warns) and are ignored. This includes Typography props passed through slots, such as `ListItemText` `slotProps.primary`.
- `Typography`'s `color` prop takes a palette name (e.g. `"success"`) or a CSS color. Theme paths such as `"success.light"` (returned by `getCurrencyColour`) only resolve inside `sx`.
- Button-like components (`Button`, `IconButton`, `ListItemButton`, `MenuItem`, `Tab`, ...) rendered with `component={Link}` or another non-button element need `nativeButton={false}`. `Tab` must be inside `Tabs`, and `MenuItem` inside `Menu`/`MenuList`/`Select`, or they throw.

- For `TextField`, pass input-component props through `slotProps.input` and native input attributes through `slotProps.htmlInput`. The old `InputProps`, `inputProps`, and `InputLabelProps` props were removed in v9.
- Since v9, Autocomplete `renderInput` params provide `slotProps.input`, `slotProps.inputLabel`, and `slotProps.htmlInput` (no more `InputProps`/`inputProps`/`InputLabelProps`). Merge them into the TextField's `slotProps`, preserving refs, event handlers, and adornments, as `AutocompleteEditTextField` does.
- Customize a Date Picker's TextField through picker `slotProps.textField`; use nested TextField `slotProps` for input customization.
- For `ListItemText`, use `slotProps.primary` and `slotProps.secondary` instead of `primaryTypographyProps` and `secondaryTypographyProps`.
- `Tooltip` accepts `title`, not typography props. For aligned or otherwise styled tooltip copy, pass a `Typography` element as `title` rather than forwarding typography props to the trigger.
- Icon-only controls need an accessible name via `aria-label` (for example, month navigation and quick-filter trigger/clear buttons).
- Keep `react-is` aligned with the exact React version. This workspace pins `react-is` to `19.3.1` (matching React 19.3.1) using Yarn `resolutions` to avoid React element validation mismatches; update the pin whenever React changes.
- References: [Material UI v9 upgrade guide](https://mui.com/material-ui/migration/upgrade-to-v9/), [Autocomplete custom input](https://mui.com/material-ui/react-autocomplete/#custom-input), [Date Picker custom field](https://mui.com/x/react-date-pickers/custom-field/). Picker `slotProps.textField` takes `PickersTextField` props, with input props nested under `slotProps.textField.slotProps`.

### Database

- MySQL via `mysql2` with pooling
- Migrations: Numbered SQL files in `db/migrations/` (e.g. `005-description.sql`) - also increment `schemaVersion` in `db.js`, which only gates whether migrations run. Applied migrations are tracked by filename number in the `migrations` table, and views/procedures are recreated after migrations run (only then: a change to `createViews.sql` or the procedures needs a migration, even an empty one like `006-accountBalancePendingOnly.sql`, to reach existing databases)
- Auto-creates schema, views, procedures on first connect
- Use `transactionWrapper()` for multi-query operations (account create, update and delete each run in one); `querySql`, `tableInsert`, `tableUpdate` and `tableDelete` take its connection as their last argument
- Validate row IDs with `parseId(value, message)` from `utils/common.js` (a positive integer, or a string of digits; 400 otherwise)
- Every envelope has a group: `categoryFromBody` requires `catGroupID` for a new one and refuses `null` (an envelope without one sorted before Available to Budget, which the pages that dropped Account Transfer by its position then removed, and broke the envelope pickers' group headings). Pages leave out Account Transfer by its ID (2), never by its place in the list

### Environment Variables

**Backend (.env):** `PORT`, `CORS_ORIGIN` (comma list), `SESSION_SECRET`, `MYSQL_*` keys, `NODE_ENV=development` for morgan logging; optional `RATE_LIMIT` (requests per IP per 15 minutes, default 5000; the e2e backend sets 100000); optional `AUTH_RATE_LIMIT` (the public sign-in routes' requests per IP per 15 minutes, default 100; the e2e backend sets 100000); optional `ASSISTANT_*` and `ANTHROPIC_API_KEY` (the budget assistant, see "Budget assistant"; off when unset); optional `MCP_ENABLED` (any value turns the MCP server on) with `PUBLIC_URL` (the app's public origin, `https://host`, required then; `OAUTH_REGISTRATION_LIMIT` is the dynamic registrations per IP per hour, default 30); optional `WEBAUTHN_RP_ID` (defaults to the first `CORS_ORIGIN` hostname) and `WEBAUTHN_RP_NAME` (defaults to `Open Envelopes`); optional `SETUP_CODE` (registering the first account needs it while set; see "Authentication"); optional `STATUS_DIR` (the status folder shared with the backup and updater containers, `/status` in the all-in-one and prod stacks; unset, nothing is read or written there) and `AUTO_UPDATE` (`1`: automatic updates are on until Settings changes them; see "Updates and backups" under Self-hosting (the status folder)); optional `TRUST_PROXY_HOPS` (the proxies whose `X-Forwarded-*` headers count for `trust proxy`, default 1, the frontend's nginx; 2 behind another proxy such as Tailscale or SWAG, so `req.ip` is the visitor's and the rate limits are per visitor; more than the real number lets a client fake its IP. nginx keeps an incoming `X-Forwarded-Proto`, else `$scheme`, so the session cookie is Secure behind HTTPS); optional `UPDATE_SOURCE` (`mock` only, for the e2e backend: the update check answers 1.0.0 without asking GitHub); optional `FEEDBACK_GITHUB_APP_ID` and `FEEDBACK_GITHUB_KEY` (Send feedback files private GitHub issues, on the installs Kristian runs only; unset, nothing is sent; [feedback.md](docs/code/feedback.md)) and `FEEDBACK_SOURCE` (`mock` only, for the e2e backend); `USAGE_ANALYTICS` (page visits, the assistant's tokens on the server settings' key and errors are counted; only `docker-compose-household.yml` sets it, so it isn't in the other compose files or a stack's variables; [usage.md](docs/code/usage.md)); `HOSTED` (the update notice says updates are installed for them; also only in `docker-compose-household.yml`)
**Frontend (.env):** `VITE_APP_BACKEND_URL`, `VITE_APP_BACKEND_PORT`, `VITE_APP_PORT`; optional `VITE_MUI_LICENSE_KEY` (MUI X license key; never commit one, and like any `VITE_` variable it ends up in the bundle) and `VITE_DEMO=1` (builds the public demo, only the sample budget: [public-demo.md](docs/ops/public-demo.md))
**Root (.env):** Used by the docker-compose files (`VITE_APP_PORT`, `BACKEND_PORT`, `MYSQL_*`, etc.); they also pass `VITE_MUI_LICENSE_KEY` to the frontend image build as a build arg (optional). The compose files pass the backend only the variables they list (the `.env` file isn't in the image): a new backend variable must be added to the `backend` environment of `docker-compose-localDb.yml` (self-hosted installs) and `docker-compose-server.yml` (the dev and prod Portainer stacks, each with its own stack variables; plan: `docs/features/compose-files.md`) as `NAME: ${NAME:-}` (the backend treats an empty value as unset; `eb-backend/test/composeFiles.test.js` fails while the two lists differ), and set in the stacks' variables in Portainer; the assistant's, MCP's and the rate limits' are there

Self-hosting, updates, backups, restore and health checks: [docs/code/self-hosting.md](docs/code/self-hosting.md).

### Docs

`docs/README.md` is the index and `docs/status.md` the board (active, next, backlog, parked, done). Folders: `user/` (guide, screenshots), `ops/` (self-hosting, deploy), `features/` (design docs of what is built, kept for the reasons), `plans/` (not built yet), `archive/` (prototypes, QA passes, reviews). A new plan goes in `plans/` with a `**Status: …**` line under its title; when it ships, move it to `features/`, update the line, and update `status.md` in the same commit. Keep how-it-works text in the area guides (`docs/code/`, see "Area guides"), not in a plan; a plan keeps the reasons. `docs/agents-log.md` records how agents did on their tasks.

### File Organization

```
eb-backend/
  Routes/           - Express route definitions
  db/queries/       - Database query modules (mirror Routes/)
  Middleware/       - Express middleware
  Services/         - Business logic (auth, passkey, passport)
  utils/            - Utilities (ApiError, common.js)

eb-frontend/
  src/
    Components/     - Reusable UI components
    Pages/          - Route page components
    Routes/         - Route definitions and loaders
    Context/        - React context providers
    Hooks/          - Custom React hooks
    Layout/         - Layout components (MainLayout owns the SSE connection)
    MuiX/           - MUI X modules, imported as #mui-x/*
    SavedLayouts/   - Tables' and charts' saved layouts (localStorage)
    Theme/          - MUI theme
    Assets/         - Static images
    utils/          - Utilities (api.js, common.js)

tests/
  specs/            - Playwright specs (pages, interactions, login, responsive layout and screens, account deletion)
  support/          - Shared fixture, passkey helpers, fixed clock, config, device sizes
  fixtures/         - seed.sql test data
  screenshots/      - Baseline screenshots and ARIA snapshots
```

### When Adding Features

1. **Backend**: Create route in `Routes/` (export it from `Routes/index.js`), matching queries in `db/queries/` (export from `db/queries/index.js`); use the `table*()` helpers with `req.eventSourceID` so SSE events are emitted
2. **Frontend**: Create page in `Pages/`, add route in `Routes/`, use `fetchWrapper` for API calls
3. **Components**: Follow MUI patterns, use existing custom columns/edit cells as templates
4. **Testing**: Put each check in the fastest layer that can make it (see "Which test goes where" under End-to-End Tests): unit tests for pure logic, `specs/api.spec.js` for what the API accepts and refuses, the other specs for what needs a page. Extend `fixtures/seed.sql` for new pages or behavior

### End-to-End Tests

- **Which test goes where.** Use the fastest layer that can make the check, and run that layer while working:
  - **Unit tests** (`yarn test` in `eb-backend` and in `eb-frontend`, milliseconds): pure functions, e.g. `utils/pickColumns.js`, the ID and date parsers and `errorHandler` in the backend (`eb-backend/test/`, Node's built-in runner, `node:assert/strict`), `utils/common.js` in the frontend (`common.test.js` beside it, Vitest; import `test`/`expect` from `vitest`). No database, server or browser; a module that needs one doesn't belong here.
  - **API tests** (`yarn test:api` in `tests`, `specs/api.spec.js`, project `api`): what a route accepts and refuses, with the `request` fixture and the saved session, straight to the backend. They must leave the data as they found it and must not insert rows, not even ones they delete again or inserts the database refuses (each uses up an auto-increment ID, and `interactions` runs afterwards on the same database). In a full run `api` runs after the read-only projects and before `interactions`.
  - **Page tests** (the other specs): what needs the UI, a second session, or data made by an earlier test. Don't add a page test for a rule the API or a unit test can check.
  - Before a push still run `yarn test` in `tests` (everything); the two unit suites are not part of it, so run them too.
- `tests/playwright.config.js` starts a fresh in-memory MariaDB 12.0.2 container (`eb-test-mysql`, port 13306; the same version as the dev and prod database, whose strict mode rejects values MySQL accepts, e.g. a timestamp with an offset in a `DATE` column), the backend (13003) and the Vite dev server (13000), so tests can run alongside a dev environment. `TEST_PORT_OFFSET=N` (default 0) shifts the three ports by N and suffixes the container name, `.auth`, `.status`, `.preview-dist`, `test-results` and `playwright-report` with `-N`, so two checkouts (or two runs) can run the suite at the same time: e.g. `TEST_PORT_OFFSET=10 TEST_WORKERS=2 yarn test`. Memory is the limit (each run is a MariaDB, a backend, Vite and up to `TEST_WORKERS` Chromiums), so use fewer workers when running two. Use a different offset per checkout; two runs with the same one would clash. The dev server is used because React and MUI only report prop, key and deprecation problems in development builds.
- "Today" is pinned to `TEST_NOW` (2022-12-20) in `support/config.cjs`: in the browser via `page.clock`, and in the backend via the `support/fixed-clock.cjs` preload (Luxon and the database's `NOW()`/`CURDATE()`). `fixtures/seed.sql` is dated around it.
- Import `test`/`expect` from `support/test.js`. It fails a test on uncaught page errors, any `console.error`, or an `/api` response of 400 or above. Use the `allowedProblems` regex option for expected ones and comment why.
- Projects run in two phases. After `setup` (seed, register the only user and save its passkey and session), the read-only projects run side by side on `TEST_WORKERS` workers (default 4; `TEST_WORKERS=1` on a busy machine): `pages` (key values, exact ARIA snapshot and screenshot per page; fully parallel), `screens-*`, `layout-*` and `login`. `interactions` (edits; serial in one worker) starts only when all of them are done: it edits the data (SSE would revalidate pages still open elsewhere), and it and `login` both sign in with the saved passkey, whose signature counter must keep increasing. `account-deletion` runs last: it deletes the test user and the whole budget. A test that loads many pages needs `test.slow()`, since the 30s timeout is tight when workers share the CPU.
- Every test carries a tag (the `tag` option of `test()` and `test.describe()`, so titles and snapshot names don't change) for the page it covers: `@dashboard`, `@transactions`, `@calendar`, `@envelope-transfer`, `@net-worth`, `@spending`, `@account-reports`, `@settings` (Budget Config's formulas also carry `@budget-formulas`, to run them alone), `@login`, `@assistant` (the budget assistant's panel, API and screenshots), `@mcp` (the MCP server and its OAuth flow; the e2e backend runs with `MCP_ENABLED`, so Settings has a Connected apps section), `@portfolio` (the Portfolio's API, ledger and Net Worth link; the interaction tests build on each other in order, from the seed alone), `@saved-layouts` (tables and charts remembering their layout), `@loans` (loans on Net Worth and their set-up in Settings > Accounts), `@limits` (the app's limits that are counted, `docs/code/usage.md`), `@getting-started` (the getting-started checklist and the starter sets), `@sample-budget` (the sample budget's pages, its screenshots and the tests that keep its answers in step with the server's; rerun it after changing a budget query or the Portfolio's answers), `@layout` (navigation, top bar, error page; every check in `responsive-layout.spec.js` also has it). A test may have several; give new tests one. `TEST_TAGS` runs only the tests with one of the given tags, joined with `|` or `,` (`TEST_TAGS='@transactions|@net-worth'`). It filters every project except `setup`, so dependency projects are filtered too (the CLI's `-g` doesn't do that). Use it after changing one page; the `interactions` tests run in file order and each starts from the previous one's state (e.g. the net worth ones build on each other, and "net worth settings" is part of `@net-worth`), so tag a test with its page only if every earlier test of that page it needs carries the tag too. Run `yarn test:quick` for changes that touch several pages and `yarn test` before a push.
- Responsive coverage runs before `interactions`, one project per screen size from `support/devices.cjs` (touch sizes use `isMobile` and `hasTouch`; every project renders at a device pixel ratio of 1 because layout only depends on CSS pixels):
  - `layout-<device>` (`specs/responsive-layout.spec.js`, all 7 sizes: phone-360, cover, tablet, inner, laptop, desktop and desktop-max, which cover every MUI breakpoint and the app's own 600, 1050 and 1200px ones) checks that each page doesn't scroll sideways, that charts keep a usable size, and that every page is reachable from the navigation. Failing checks caused by a real layout defect are listed in `KNOWN_DEFECTS` at the top of the spec and run as `test.fail()`; remove the entry when a fix makes the check pass.
  - `screens-<device>` (`specs/responsive-screens.spec.js`, cover 480×1120, inner 875×971 and desktop 1986×1127) holds screenshot baselines under `screenshots/responsive-screens.spec.js/<device>/` for every page and the main overlays (navigation, envelope balances, dialogs, a row in edit mode). Use `--project=layout-cover` or `--project=screens-cover` to run one size.
- Registration is closed once an account exists. For another session, import the saved passkey with `addSavedPasskey`, sign in (`signIn`: the sign-in screen does it by itself), then `savePasskey` again so the signature counter keeps increasing.
- Known app bugs are listed in `KNOWN_ISSUES.md`; those with tests are marked `test.fail()`. When one starts passing, Playwright reports it; remove `test.fail()` and update `KNOWN_ISSUES.md`.
- `VITE_MUI_LICENSE_KEY` is not overridden, and the tests pass with or without a key.
- Without a license key, Premium logs the "MUI X: Missing license key" message with `console.error` and draws a watermark. `support/test.js` reports that one message as a warning (any other license problem still fails) and hides the watermark with an injected style (it has only inline styles, so it is matched by them), so ARIA snapshots and screenshots do not depend on the key. It also sets `__MUI_X_TELEMETRY_DISABLED__` so the development build does not post to x-telemetry.mui.com.
- With `checkboxSelection` a row's accessible name starts with "Select row" and its first `gridcell` is the checkbox (data cells start at `nth(1)`); in a row being edited `getByRole("checkbox")` also matches boolean cells, so name the one you mean. The `row()` helpers in `interactions.spec.js` and `pages.spec.js` allow the prefix.
- Screenshots are per platform (`-linux.png`) with a 20-pixel tolerance; ARIA snapshots are platform-independent. `support/screenshot.css` hides the app title (it differs between dev and production builds) and leaves out the sidebar's version (it changes with every release). Review the diffs in the report before running `yarn test:update`; a small icon change is only a few hundred pixels.

### Code Quality

- Run `yarn lint` before committing (both frontend and backend)
- Bump the app version before every push to `dev`, in the last commit of the push: `version` in `eb-frontend/package.json` (the sidebar shows it as `v…`). Use a patch bump (0.0.1) for anything that is not a big feature (fixes, internal changes, dependency bumps, docs, small additions), minor for big features, major for big reworks. The backend's `version` is unused; leave it
- **Tests on GitHub:** `.github/workflows/tests.yml` runs lint and the unit tests of both packages and the API tests, on every pull request and push to `release`, and first in `deploy.yml` and `images.yml`, which stop when it fails. It uses GitHub's own runners, never the self-hosted one, and leaves out the page tests, so still run those here before a push
- Every push to `dev` redeploys the dev site and every push to `master` the prod site: `.github/workflows/deploy.yml` POSTs to that branch's Portainer stack webhook (repo secrets `PORTAINER_WEBHOOK_URL` for dev and `PORTAINER_MASTER_WEBHOOK_URL` for master, both `https://portainer.ourhippocampus.ca/api/stacks/webhooks/<uuid>`; `DEPLOY_TOKEN`, if set, is sent as SWAG's `X-Deploy-Token` header). It runs on the self-hosted runner on TrueNAS (`docker-compose-runner.yml`, labels `self-hosted, truenas`), because the router's banIP allowlist blocked GitHub's own runners until 30 Dec 2026; setup and reasons in `docs/ops/deploy-runner.md`. It can also be run by hand from the Actions tab
- No linting warnings allowed
- Use `asyncHandler` wrapper for all async route handlers
- Validate user inputs before database operations
- Centralized error handler in `Middleware/errorHandler.js`
- Frontend errors surfaced via route `errorElement` and snackbar
