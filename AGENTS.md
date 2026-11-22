# Agent Development Guide

## Build & Development Commands

Use Node 24 (the Docker images' version). React Router 8, Vite 8 and ESLint 10 need at least Node 22.22 / 20.19.

**Backend (eb-backend):**

- `yarn install` - Install dependencies (Yarn 4.1.0)
- `yarn start` - Run dev server with nodemon (watches .js, .sql, .json, .env)
- `yarn lint` - Run ESLint (exits on warnings)
- `yarn test` - Unit tests (`node --test`, files in `test/*.test.js`; well under a second)
- `MYSQL_DATABASE=<new name> node scripts/demoData.js` - Fill an empty database with just over a year of realistic data up to today, for the dev site (refuses a database that has transactions; no user, so register afterwards)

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
- Small things (a helper, a label) the orchestrator does itself, while the
  subagents run.
- When work starts, add a line under "In progress" in `docs/status.md`.

**Subagents.**

- Start each one with the Agent tool: `isolation: "worktree"` (its own git
  worktree under `.claude/worktrees/`, ignored by git, on a branch off
  `dev`) and `run_in_background: true`. One subagent per independent piece;
  two never touch the same files.
- Sonnet for contained UI work that follows an existing pattern; Opus for
  security, design-heavy or cross-cutting work.
- A worktree has no `node_modules`: the subagent runs `yarn install` in the
  packages it tests (or links the main checkout's and removes the link
  before committing).
- Every brief says:
  - read this file first;
  - what done looks like, and the files and existing examples to follow;
  - the decisions already made, and what is out of scope;
  - the rules below;
  - what to report.
- **Rules for subagents:**
  - Run only `yarn lint` and `yarn test` (unit tests) in the packages you
    touch. Never the Playwright suite or `yarn test:update`: it is slow, and
    parallel runs exhaust memory and clash on ports. Write or adjust the
    e2e specs anyway.
  - Don't start dev servers.
  - Don't write `while pgrep -f …` / `until ! pgrep -f …` wait loops (they
    match themselves and never end); run a command in the foreground or in
    the background and wait for it to finish.
  - Commit on your branch, one commit per phase. Don't push, merge or bump
    the version.
  - Leave `docs/status.md` and `KNOWN_ISSUES.md` to the orchestrator.
    Update this file for what you change.
  - Note unrelated bugs you find in your report; don't fix them in this
    change.
  - If the code doesn't fit the brief, stop and report.
- **The report:** the branch and its commits; the files and migrations; what
  could not be done or verified; which e2e specs and snapshots will need a
  run or a re-record.
- The orchestrator waits for each subagent's completion notice instead of
  polling, and treats the report as a claim to check, not as proof.

**Review and merge (orchestrator).**

- Read each diff before merging (`git diff dev...<branch>`), most carefully
  where it touches auth, data or migrations. Merge with
  `git merge --no-ff <branch>`.
- If the main checkout is on another branch, work in a temporary worktree of
  `dev` (`git worktree add <scratch dir> dev`, commit there, then
  `git worktree remove`): a branch held by one worktree can't be checked out
  in another, and the user's checkout stays as they left it.
- After merging: `yarn install`, `yarn lint` and the unit tests in both
  packages. Add the tests the agent left out (often a phone-width or
  interaction test), then run the touched pages' tagged tests
  (`TEST_TAGS=@settings yarn test`).
- **Seeing a change in a browser:** the dev database is the user's real
  development data, and signing in needs their passkey, which an agent
  can't use. So check through the e2e setup instead (its own MariaDB,
  seed data and test passkey): write or extend a test, and read the
  screenshots it records (`tests/test-results/**/*-actual.png`, or the
  baseline a new `toHaveScreenshot` writes). The cover-screen
  `screens-cover` project shows the phone layout.
- **Then one full suite:** `TEST_WORKERS=1 yarn test` in `tests`, in the
  background, with the local dev servers stopped. The default 4 workers ran
  this machine out of memory; one worker takes about half an hour. A failed
  read-only project stops `interactions` from running, so fix those first
  and rerun.
  - Look at every changed screenshot before re-recording it
    (`yarn test:update`). A diff can be a real bug: an error message showing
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
  `gh run list --branch dev --limit 1`). The workflow only calls Portainer's
  webhook; Portainer then rebuilds the stack, which takes a few minutes. An
  instant 502 from the webhook means Portainer itself is down: ask the user
  to start it. The new version shows in the top bar of the dev site.

## Code Style Guidelines

### Import Style

**Backend (CommonJS):** `const { asyncHandler } = require("../Middleware");` - destructuring for local modules, require for third-party
**Frontend (ES Modules):** `import { GridActionsCellItem } from "#mui-x/dataGrid";` - named imports, group external then local. Import Data Grid, Date Picker and Charts pieces through `#mui-x/dataGrid`, `#mui-x/datePickers` and `#mui-x/charts` (see "MUI X plan" under DataGrid), never from `@mui/x-*` directly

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

**Frontend:** Use `fetchWrapper` for all API calls; catches and throws `ApiError` automatically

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
- Routing is React Router 8 data mode: import hooks and components from `react-router` (`react-router-dom` no longer exists) and `RouterProvider` from `react-router/dom`; top-level routes set `HydrateFallback` for the initial load
- `useEffect` for side effects (include dependency array)
- `useRef` for DataGrid API refs and non-rendering values
- Minimal `StateContext` for global UI state only; read it with React 19's `use(StateContext)` and render `<StateContext value={...}>` as the provider
- Light and dark: `Theme/MainTheme.js` exports the app's theme with Material UI's `colorSchemes` (light and dark), given to `<ThemeProvider theme={appTheme} noSsr>` in `MainLayout` and `LoadingSpinner`. Read or change the mode with `useColorScheme()` (`mode` is `system`, `light` or `dark`; Material UI keeps it in `localStorage`): Settings > Display has the choice, the account menu a toggle. Don't keep the mode in React state
- Cleanup in useEffect return (e.g., SSE listeners)

### Backend Routes & Queries

**Routes:** `router.route("/resource").get(asyncHandler(...))` pattern; always validate inputs before queries
**Queries:** Functions in `db/queries/` use `querySql()`, `tableInsert()`, `tableUpdate()`, `tableDelete()` from `db/db.js`; validate and throw `ApiError`
**Request bodies:** never hand `req.body` to `tableInsert()`/`tableUpdate()`. Each query module has a column map and a `<thing>FromBody(body, isNew)` (e.g. `transactionFromBody` in `Transaction.queries.js`) built on `pickColumns(body, columns, { required })` from `utils/pickColumns.js`, and the route passes its result on. It keeps the listed columns, checks each value (`id`, `date`, `amount(digits)`, `flag`, `text(max)`, `integer(min, max)`, `nullable(check)`), drops every other key (so pages may send grid-only fields) and answers 400 for a bad or missing value. Add a new column to its map or clients can't set it. `tableUpdate()` answers 400 for an update with nothing to set or for an ID that doesn't exist. `errorHandler` only sends the message of an `ApiError` or a 4xx; other errors answer "Internal server error", and duplicate-key and foreign-key errors become a 400 with a plain message

### Got Paid, monthly budgets and Extra transfers

Plan and reasoning: `docs/features/got-paid-rework.md`. Logic in `eb-backend/db/AutoCatTrans.sql`, run by `autoCatTransfer` (the preview and the tooltip total, `GET /envelope-transfer/autoTransfer?date=`) and `autoCatTransferInsert` (`POST` with `{ date }`; one `tableInsert` per row inside one transaction).

- Both calls need the user's local date as `yyyy-MM-dd` (the browser's `DateTime.now().toISODate()`; the backend validates it with `parseISODate` and answers 400 otherwise). It is the transfers' date and decides "this month", because the database server's clock is UTC.
- Each envelope gets its monthly budget minus what was moved in this month (transfers into it minus out of it, `catTranExtra` ones excluded), divided by the paycheques left (`FLOOR(timeOpLength / 12)` of Available to Budget minus the month's latest `catTranAutoTran`). With none left it gets the whole shortfall. It never gets more than the shortfall, nothing when full or over budget, and hidden or deleted envelopes are skipped. Moving money between envelopes counts as budgeting.
- An envelope's budget is for the period of its Frequency (`timeOpID`; none means monthly): monthly amount = `categoryBudget * timeOpLength / 12`, rounded to cents (`monthlyBudget()` in `utils/common.js` does the same in the browser). Budget Config shows it in the read-only Monthly column, and its "To Allocate" sum uses it.
- `categoryTransfer.catTranExtra` marks a transfer that doesn't count towards the monthly budget (it replaced the memo "Extra"; migration 007 flagged every memo starting with "Extra"). It is an ordinary editable checkbox column on Envelope Transfer, so it is undoable, exported and sent in SSE events.
- The Got Paid button is disabled while a click runs and asks first ("Transfer anyway?") when Available to Budget's balance (the sidebar loader's `categoryBalances`, route id `sidebar`) is below the total. `ToolbarActionButton` takes `disabled`.

### Budget formulas (Budget Config)

Plan, findings and what is left: `docs/plans/budget-config-formulas.md`. An envelope's budget can be a formula (`=12.99*1.13`, `=B2/10`, `=INCOME()/50`); the grid works it out and the result is saved as the budget.

- **Storage:** `category.categoryBudgetFormula` (migration 020, also in `setupDatabase.sql`, which a new database uses instead of the migrations) holds the typed text, `categoryBudget` its result rounded to cents, and only that number is read by Got Paid, the Dashboard, the assistant and "To Allocate". The backend checks the text (starts with `=`, at most 500 characters, `null` clears it) and never evaluates it. A body that sets `categoryBudget` without `categoryBudgetFormula` also sets the formula to `null` (`categoryFromBody`), as typing a number over a formula does in a spreadsheet, so the Dashboard, the assistant and MCP can't leave a formula behind that no longer matches the budget; a body that doesn't set the budget leaves the formula alone.
- **Grid** (`Pages/Settings/BudgetSettings.jsx`): the Budget column sits on the field `categoryBudgetFormula` (MUI's formula engine reads a formula from `row[field]`), is a `string` column (a number input drops a typed `=`) with `allowFormulas`, shows `categoryBudget` when there is no formula (`valueGetter`) and a typed number replaces the formula (`valueSetter`). The formula feature is injected with `featureDependencies={{ formula: formulaFeature }}` (re-exported from `#mui-x/dataGrid`, with `FormulaBar` and `GRID_FORMULA_FUNCTIONS`). The engine works every formula out again when a column's `valueGetter` is a new function, so the Frequency and Monthly getters are made in a `useMemo`. A reference is stored by the row's ID (canonical `REF(COLUMN("categoryBudgetFormula"), ROW(3))`, so the field name is part of every stored formula); `formulaA1Notation` shows it as `B2` (and adds a row-number column and column letters). `processRowUpdate` puts a formula row into the grid, reads the result with `gridCellFormulaResultSelector` and saves it as `categoryBudget`; an error result (`#CYCLE!`, `#DIV/0!`, `#REF!`) or a range (`budgetFormula.js`: `unsupportedFormulaPart`) is refused with an error the snackbar shows. Pure parts and unit tests: `Pages/Settings/budgetFormula.js`.
- **Editing:** a cell that holds a formula opens MUI's floating editor (colours, outlines the referenced cells, grows as it wraps); `FormulaBar` in the toolbar (desktop) edits the focused cell and shows the result live, committing on Enter through `processRowUpdate`. Typing `=` straight into a plain cell gives a plain text input (no editor until the formula is saved). `Pages/Settings/formulaPointMode.js` adds click-to-reference: while a formula editor's caret is after `=`, an operator, `(` or `,`, a mouse-down on a cell types its A1 address (the Monthly cell for a Monthly click, else the Budget) and the sidebar's income and pay type `INCOME()` and `PAYCHECK()` (`payFunctions`, from the saved pay). It cancels the mouse-down, mouse-up and click (MUI moves the focus to the cell on mouse-up, which ends the edit) and types with `execCommand("insertText")`.
- **Dependents** (`Pages/Settings/budgetDependents.js`): after a save that can change a result, `settleBudgets` reads every formula row's result (`gridFormulaLookupSelector`), rounds it to cents, compares it with the stored `categoryBudget` and puts the differences into the grid with `updateRows`, pass after pass (a row's Monthly is read again only once the row is a new object, and a formula can read another's), up to `MAX_PASSES`, then "Circular reference". A result that is an error, or a row that isn't saved yet, is skipped (a formula whose envelope was deleted keeps its stored budget); only the row being saved is refused for an error. The grid works results out as `updateRows` runs, so nothing waits. `saveBudgets` then sends one PATCH per changed row, in parallel (no bulk endpoint, as in `useGridBulkEdit`); one that fails goes back to its stored budget and the user is told. `saveEnvelope` (grid edit and phone dialog) saves the row, then the dependents, and records one `history.recordSaveMany` step, so Undo puts back every row and the grid works them out again. The sidebar's pay goes through `savePay`: it saves Available to Budget, waits for the grid to take the new `INCOME()` and `PAYCHECK()` (an effect after the grid's own, since a parent's effects follow its children's), settles and saves the dependents, and pushes one `payChange` step (`resources/category.js`: the pay row isn't in the grid, so the kind saves it itself and uses `editRows` for the envelopes; a kind may give its own label with `describe`). On opening the page, and after deleting an envelope, what the formulas work out to is saved quietly (no undo step) with a snackbar ("Updated 2 budgets from their formulas"), which also catches budgets changed on the Dashboard. Not covered: a pay or budget changed in another tab or by the assistant while the page is open updates the grid's results, not the stored budgets, until the page opens again.
- **Not done yet:** `GROUP()`, the delete warning, formulas on the Dashboard and in the phone dialog (typing a number there clears the formula).

### Portfolio

Plan and reasons: `docs/plans/portfolio-tracker.md` (status: `docs/plans/portfolio-tracker-handoff.md`). Investment accounts valued from a trade log, in CAD, with prices from Yahoo; separate from the budget (no transaction or envelope link).

- **Tables** (migration 021): `portfolioAccount` (soft delete, `netWorthCatID` when linked), `security` (Yahoo symbol, `CAD` | `USD`), `securityPrice` (daily close per security, `priceManual` for a typed-in one), `fxRate` (USD/CAD per day), `portfolioActivity` (buy, sell, deposit, withdrawal, dividend; shares and price in the security's currency, `activityAmount` the CAD amount the broker booked, `activityBookingDate` when it was booked if later), and `netWorth.portfolioAccountID` on generated Net Worth entries.
- **Ledger** (`utils/portfolio.js`, pure, `test/portfolio.test.js`): `portfolioAt(activities, cutoff, prices, usdToCad)` applies an account's activities in fill order (date, then fill time where given, then ID) and values it; `valueHistory` values many dates in one pass (the page's daily history, the Net Worth month ends) and must give the same values. Cash is what was booked by the cutoff, `pendingCash` the known amounts booked later; the value counts both. A value is `null` (incomplete, never 0) only when a CAD amount, a price or a USD rate is missing. `cost` is the CAD cost basis (the booked debits, sales at average cost) that gains use; `avgCost` is per share in the security's own currency, from the fills (broker fill amount, else shares x price, plus the fee). A sale of more shares than are held throws a 400.
- **Routes** (`Routes/Portfolio.route.js`; queries in `Portfolio.queries.js`): `GET /api/portfolio?date=` is the page's whole snapshot and `GET /api/portfolio/balances` the Accounts panel's, both from saved prices only. Activity `POST`, `PATCH` and `DELETE` (`{ activityID }` or `{ ids }`, through `tableDeleteMany`) need `today` (the local date, within a day of the server's) and run `syncLinked` afterwards. `PATCH` takes a partial row (the grid edits inline; `null` clears a field): it is laid over the stored row, then the whole row is checked (`prepareActivity`) and the account's ledger replayed. A CAD security's trade or dividend with no CAD amount gets one from the fill; a USD one may stay without (not converted yet), but then can't have a booking date.
- **Prices** (`Services/prices.service.js`, the only module that imports `yahoo-finance2`; `PortfolioPrices.queries.js` saves): `POST /api/portfolio/refresh { date, force }` backfills each used security from a week before its first activity, then tops it up (skipped within an hour of the last fetch unless forced), plus USD/CAD (`USDCAD=X`); a fetched close never replaces a manual one (`PUT /api/portfolio/price`). `PRICE_SOURCE=mock` (the e2e backend) answers 160 for every weekday and 1.4 for USD/CAD, and a search with one made-up match.
- **Net Worth link** (`PortfolioNetWorth.queries.js`): `POST .../accounts/:id/net-worth/preview` lists the manual entries a link would replace (in completed months from the first activity that have a value) with a token; `PUT` with the token links (refused when the preview changed), deletes them and writes one entry per completed month end; `DELETE` unlinks, which makes the generated entries manual. `syncLinked` adds and updates generated entries, skipping months with a manual entry and leaving a month that became incomplete as it was. Generated entries are read-only in `NetWorth.queries.js`, and a linked item can't be deleted or made a liability.
- **Tests:** unit tests above; refusals in `specs/api.spec.js` ("portfolio"); the ledger and link flows through the API in `specs/interactions.spec.js` ("portfolio ledger and Net Worth link", after the Net Worth tests; its last test removes what it added and hides its account). All tagged `@portfolio`. The seed has a TFSA and an RRSP holding XEQT.TO (CAD) and AAPL (USD), prices and rates from Aug 29 to TEST_NOW, and a sale booked after TEST_NOW (pending cash); its prices count as fetched half an hour before TEST_NOW, so only a forced refresh replaces them.

### Budget assistant

Plan: `docs/features/assistant/plan.md` (spike findings: `docs/features/assistant/spike.md`). Phase 1 was a read-only chat; phase 2 adds write tools that wait for the user's Approve. All tools are in `eb-backend/Assistant/tools/`.

- **Backend:** `Routes/Assistant.route.js` (`GET /api/assistant` -> `{ enabled, models: [{ id, label, provider, prices }], approval, mcp, budgetEmpty }`; `POST /api/assistant/chat` with `{ messages, today, modelID }`: validates `today` with `parseISODate`, at most 1,000 messages, a 5 MB JSON body limit, then `streamText` with `stopWhen: isStepCount(8)`, aborted when the client disconnects, piped back as the AI SDK UI message stream; its own per-IP limit, `ASSISTANT_RATE_LIMIT` per 15 minutes, default 100). The history goes to the model through `historyForModel` (`Assistant/modelHistory.js`: drops reasoning with no answer or tool call after it in its step, and assistant messages with nothing left, which a failed or stopped reply leaves and OpenAI's models refuse); the saved conversation keeps everything. A long chat goes to the model as its newest 40 messages, starting at a question (`newestMessages` in `modelHistory.js`), and the prompt then says older ones were left out and adds the conversation's saved summary; the request and the saved conversation keep the whole chat. A failed model call reaches the panel as "The assistant failed: <the error's message>" (`chatErrorText`, `toUIMessageStream`'s `onError`, with `redactToolErrors: false`) and is logged. `Assistant/aiSdkTools.js` turns the tool registry into AI SDK tools (an `ApiError` becomes the tool's error result, other errors are logged and hidden), `Assistant/model.js` picks the model, `Assistant/systemPrompt.js` is the prompt, `Assistant/mockModel.js` is the scripted test model.
- **Add a tool:** add `{ name, description, input (zod), readOnly, run(args, ctx) }` to a file in `Assistant/tools/` (listed in its `index.js`), plus a label in `eb-frontend/src/Assistant/toolLabels.js` ("Looked up vendors"). Nothing else changes.
- **Write tools (phase 2):** `readOnly: false`, plus `destructive: true` on deletes (names `delete_*`; a unit test checks it). One tool per real action of the app (transactions, envelope transfers and Got Paid, envelopes and their groups, accounts, vendors, net worth entries and items); a split has no query, so it isn't a tool. A tool's `run` calls the same `<thing>FromBody` and query function as the route, so it can't do what the API refuses (inline route logic such as the "not found" check on deletes is `assertDeleted` in `tools/schemas.js`). Tools take IDs; the read tools supply them (`list_envelope_groups`, `list_frequencies`, `list_net_worth_*` exist for that). Every write tool's input has a required `summary` (the sentence the approval card shows; `aiSdkTools.js` strips it before `run`, so anything else calling `run` strips it too).
- **Approval:** `Assistant/approval.js`. `streamText` gets `toolApproval: { name: "user-approval" }` for every non-readOnly tool and `experimental_toolApprovalSecret`, an HMAC of `SESSION_SECRET` with a fixed label (no extra env value); the model's call then ends the stream, and the frontend's `useChat` posts the continuation after Approve or Deny (`sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses`; the panel's adapter forwards MUI's buttons to `chat.addToolApprovalResponse`). The signature stops a client approving a call the server never asked about. With two or more calls waiting in the newest reply, `ApproveAllBar.jsx` (above the composer, with the panel's alerts: ChatBox's `conversationRoot` slot, `ThreadRoot` in `AssistantPanel.jsx`; `waitingApprovals.js` finds them) answers them all through the same `addToolApprovalResponse`, so it is one continuation and each change stays its own undo step. The setting is `user.userAssistantApproval` (`"ask"`, the default, or `"allow"`, which sends an empty `toolApproval`): `GET /api/assistant` returns it as `approval`, `PATCH /api/assistant/settings` with `{ approval }` saves it, and the panel header's settings menu ("Ask before changes") sets it. The card's title is the `summary` alone (the tool's label when there is none; `toMuiMessages.js`) and wraps, and the raw arguments and the result are collapsed through `slotProps.messageContent.partProps`. A message's reasoning parts become one `data-reasoning` part (`ReasoningPartRenderer.jsx`: one line with the latest title, opening to one `<details>` per step).
- **SSE source ID:** the chat's tool writes pass `assistant:<tab ID>` as `ctx.sourceID` (`sseSourceID(req)` in the route: the `x-tab-id` header, validated with `validTabId`; plain `"assistant"` without one, and for MCP) instead of the tab's own ID, so the open page of the tab that chatted gets the events and its grids update like another session's would (`sendEvent` skips only an exact match). `sendEvent` adds `source` to the payload of such events; `MainLayout` skips `dropStale` for `source === "assistant:<this tab's ID>"`, so the asking tab keeps the undo step its assistant just made, while other tabs drop stale steps as usual.
- **Undo (phase 6):** a write tool's `run` can be wrapped with `recorded(table, kind, idsOf, run)` (`tools/recorded.js`): it reads the rows before and after and adds `change: { table, kind: "create"|"update"|"delete", rows: [{ id, before, after }], transferID? }` to the result, the rows as the database holds them (`table` is the undo resource's name; `delete_envelope` with a moved balance has the transfer's ID in `transferID`, `got_paid` has a row per transfer). In the panel `useAssistantUndo(chat.messages)` pushes one step per finished tool call (once per `toolCallId`) built by `stepFromChange` (`assistantUndoStep.js`, pure and unit-tested; no tool-to-resource table is needed, since the backend names the table); the top bar then reads "Undo add vendor". Recorded: vendors, envelopes (also deleted with a moved balance), envelope groups (added, renamed, deleted), transactions, envelope transfers, Got Paid, net worth entries and items. Not recorded (no resource can undo them, see "Undo and redo", "Not covered"): accounts (an account's starting balance isn't a column). A new write tool on a table with an undo resource is wrapped the same way.
- **Views and charts (phase 7):** browser tools have `browser: true` in the registry (`tools/browser.js`: `open_page`, `set_grid_view`, `show_chart`) and no `run()`; they are `readOnly`, so they need no approval, and `registerMcpTools` skips them (an outside agent has no page). `aiSdkTools.js` gives them no `execute`, so the stream ends at the call; the panel's `useChat` `onToolCall` runs `runBrowserTool` (`Assistant/browserTools.js`) and calls `chat.addToolOutput` (a thrown `Error` becomes `output-error`, which the model reads), and `sendAutomaticallyWhen` continues after the outputs as well as after approvals. `open_page` navigates to `PAGE_PATHS` (the router's `routes`). A page's main grid calls `useAssistantGrid(name, apiRef)` (`Assistant/assistantGrids.js`; Transactions `transactions`, Envelope Transfer `envelope_transfers`, Net Worth entries `net_worth_entries`) and spreads the result (`aiAssistant` and `onPrompt`) on the grid: it registers the grid while mounted, and `set_grid_view` waits for it (a page just opened), turns its input into Data Grid Premium's own `PromptResponse` (`gridView.js`, pure and unit-tested) and applies it through the grid's `apiRef.aiAssistant.processPrompt()` (the apply function itself isn't exported; `onPrompt` hands over the ready response), so filters, sorting, row grouping, aggregation and pivoting come from MUI's code. A call describes the whole view (what it leaves out is cleared, and MUI moves filtered and aggregated columns to the front and clears the checked rows). ID columns (envelope, account, vendor, item) are filtered by the name the user sees: `gridView.js` looks the ID up in the column's `valueOptions` (`getOptionValue`/`getOptionLabel`) and answers with the list of names for an unknown one; yes/no values go as `"true"`/`"false"` text, since the grid ignores a boolean `false`. The result tells the model the columns (field, header, type, operators, option names), and an unknown column or operator lists the valid ones. The grid's `chart` is left out (see `docs/features/assistant/plan.md`). `show_chart` draws a bar, line or pie chart from data in the call: `toMuiMessages` turns its part into `data-chart` (a `tool` part renderer would replace every tool card, approval included) and `ChartPartRenderer.jsx` draws it with `#mui-x/charts` (`chartProps.js`). Mock phrases: "show transactions over N" (`open_page` then `set_grid_view` with an amount filter, in one step) and "chart" (`show_chart`); tests are the last two of the `@assistant` tests in `specs/interactions.spec.js`.
- **Frontend:** the top bar's `AssistantButton` shows only when the main layout loader's `GET /api/assistant` says enabled. `AssistantHost` (in `MainLayout`) lazy-loads `AssistantPanel` on first open and keeps it mounted, so the conversation survives closing the panel and navigating; a reload reopens the saved one (see "Saved conversations" below), and "New chat" starts a conversation with a new ID. From 600px the panel is a persistent right drawer beside the page, below that (`LIST_VIEW_BREAKPOINT`) a full-screen dialog. `useChat` (`@ai-sdk/react`) owns the conversation; MUI X Chat's `ChatBox` (`@mui/x-chat` alpha, imported from `#mui-x/chat`) only renders it, through the controlled `messages` (`toMuiMessages.js`); our own stop button replaces the send one while streaming, and `chat.error` is shown as an alert. A 401 opens the sign-in dialog (`notifySignedOut` in `utils/api.js`).
- **Providers and models (phase 4):** chosen in Settings > Assistant (`Pages/Settings/AssistantSettings.jsx`, `ProviderDialog.jsx`; `knownModelPrices.js` prefills prices for `claude-sonnet-5-5`, `claude-opus-5-5` and `claude-haiku-5-5` only). Tables `assistantProvider` (name, kind `anthropic` | `openai-compatible`, base URL, encrypted key) and `assistantModel` (name, label, prices per million tokens: input, output, cached input; all nullable), migration 011. Routes `/api/assistant/providers` (`Routes/AssistantProviders.route.js`; `GET` also says `canStoreKeys`; a body is read with `providerFromBody`, and its `models` list replaces the saved one, keeping the `modelID`s it names). The queries use `querySql`, not the `table*` helpers, so no SSE event carries the encrypted key. **Keys are write-only:** no response holds one, only `hasKey` and `providerKeyLast4`; `providerKey` in a body sets (string) or removes (null) it. They are encrypted with AES-256-GCM (`Assistant/secrets.js`, a random IV per key) under the master key `ASSISTANT_SECRET_KEY` (32 bytes in base64, `openssl rand -base64 32`, backend `.env`, never in the database; losing it means entering the keys again). Without it saving a key answers 400 ("Set ASSISTANT_SECRET_KEY to store keys."), while a provider with no key (Ollama) works. The e2e backend sets a test-only master key. `Assistant/model.js` lists the models (`loadModels()`: the `.env` one first, as id `env` under the read-only provider "From server settings", then the database ones by their `modelID` as text), `chooseModel()` takes the one the request's `modelID` names, else the first (a client can't name an unconfigured one), and `modelSettings()` builds it; the Anthropic-only provider options stay on the anthropic kind. With `ASSISTANT_PROVIDER=mock` every model answers from the scripted model, whatever its provider.
- **Saved conversations (phase 5):** table `assistantConversation` (migration 013), primary key (`userID`, `conversationID`), no auto-increment; the ID is the `id` `useChat` sends in every chat request (`conversationID()` in `db/queries/AssistantConversation.queries.js` allows up to 64 of `[A-Za-z0-9_-]`; a chat request without a valid one answers 400). The queries use `querySql` and are all scoped to `req.user.userID`, so another user's conversation answers 404; no SSE events. The chat route saves in `toUIMessageStream`'s `onEnd` (upsert of the messages as JSON; a new conversation's title is its first question, one line, at most 60 characters, and a later save keeps a renamed title). `Routes/AssistantConversations.route.js`: `GET /api/assistant/conversations` (`id`, `title`, `updated`, newest first), `GET/PATCH { title }/DELETE .../:id`. In the panel `ConversationMenu.jsx` (header's history button: a plain popover list to reopen, rename, delete; MUI X Chat's own list has no rename or delete) and `conversationChoice.js` (the open conversation's ID in `localStorage` under `assistantConversationID`). `AssistantPanel` holds `{ id, messages }` and gives both to `useChat`, so a new ID is a new chat starting from the saved messages; on first open it fetches the stored one and `setMessages`. Before showing saved messages it calls `markSeen` (returned by `useAssistantUndo`; `finishedChangeIds` in `assistantUndoStep.js`), so changes made earlier don't become undo steps again; a call still waiting for Approve isn't marked and is recorded when approved. API tests delete the conversation their chat calls save (`afterAll` in `specs/api.spec.js`).
- **Memory (phase 5b):** table `assistantMemory` (migration 014: `memoryID`, `userID`, `memoryKind` `preference|decision|goal|fact`, `memoryText` up to 500 characters, created, updated, `memoryConversationID`), the switch `user.userAssistantMemory` (on by default) and, on `assistantConversation`, `conversationSummary` plus `conversationSummaryCount` (the message count the summary covered). `db/queries/AssistantMemory.queries.js` uses `querySql`, all scoped to the user, and reads a note through `memoryFromBody(body, isNew)`; no SSE events. Tools in `Assistant/tools/memory.js`: `remember`, `update_memory`, `forget` and the read-only `search_memory` (notes plus conversations' titles and summaries, plain `LIKE` on the words of the query). **Tool flag `approval: false`** (only the memory writes): the tool is not `readOnly` (over MCP it still needs `budget:write`) but `toolApprovalFor` leaves it out, so it never waits for Approve; such a tool has no `summary` argument (the card title is "Remembered: <text>", `toMuiMessages.js`), isn't recorded for undo, and the test for write tools skips it. A tool's `ctx` now also has `userID` (the chat route, and MCP from the token's `sub`) and, in the chat, `conversationID`; every memory tool refuses when the user's switch is off, and the chat route leaves them out then and puts no notes in the prompt. `Assistant/memoryPrompt.js` (pure) builds the prompt section: the rules (what to remember, what never to store, update rather than duplicate, record advice the user turned down) and the notes with their IDs, at most 40 notes and about 4,000 characters, goals and preferences first, then the newest, with a line saying `search_memory` finds the rest. `Assistant/summary.js`: after a reply is saved (and memory is on) the chat route calls `summarizeConversation` in the background (`generateText` with the model the chat used); it runs only with no summary yet or at least 6 messages added since the last one (`needsSummary`), and a new one is written from the previous summary and the messages since (`summaryPrompt`), so a long chat's start stays in it, and a failure is logged and ignored. The mock model answers that call from `doGenerate` ("Mock summary of the conversation.") and `remember <text>` calls `remember` with kind `preference`. Routes `GET/PATCH /api/assistant/memory` (`{ enabled, notes }`; PATCH `{ enabled }`) and `PATCH/DELETE /api/assistant/memory/:id` (`Routes/AssistantMemory.route.js`); the Settings > Assistant loader fetches both, and `Pages/Settings/MemorySettings.jsx` is the "Memory" section (switch, notes with Edit and Delete). While a chat is empty the `ChatBox` `suggestions` prop shows starter prompts ("Set up my budget", "Monthly check-in", ...; a click fills the composer); `features.suggestions` is off once there are messages. Tests: `eb-backend/test/assistantMemory.test.js`, the API refusals in `specs/api.spec.js` ("assistant memory"), and the last test of `specs/interactions.spec.js`.
- **Model picker and usage (phase 4b):** the composer's toolbar slot holds `ModelPicker.jsx` (grouped by provider, hidden with one model; the choice is in `localStorage` under `assistantModelID`, `modelChoice.js`, read at each request). `toUIMessageStream` gets `messageMetadata`: at finish `{ modelID, usage: { input, output, cachedInput } }` (input includes the cached tokens; a reply continuing the last message after an Approve adds to that message's usage). The bubble shows "1.2K in · 321 out" under it (counts abbreviated from a thousand) (`MessageContentWithUsage` in `AssistantPanel.jsx`), the header the conversation's total and, if every reply's model has input and output prices, "≈ $0.03". All the arithmetic is in `eb-frontend/src/Assistant/usage.js` (a missing cached price counts cached tokens at the input price).
- **Images and CSV files:** plan and reasons in `docs/features/assistant/images.md` (CSV: `docs/features/assistant/setup-guide.md`). The composer's attach button shows for every model and takes CSV files (`text/csv`, `text/plain` or `application/vnd.ms-excel`, `CSV_TYPES` in `uploadAttachment.js`; at most 200 KB of valid UTF-8 with no NUL bytes, `isCsvText`, stored as `text/csv`, uploaded as they are; `ImagePartRenderer.jsx` shows one as a chip that downloads it); images (and pasting an image into the text box: `PasteImagesTextArea.jsx`, the `composerInput` slot, since MUI X Chat only takes files from its button) are accepted only when the chosen model has `vision` (`GET /api/assistant`'s models; `assistantModel.modelVision`, migration 015, the "Accepts images" switch in `ProviderDialog.jsx`; the `.env` model always has it). The panel's adapter shrinks each image with `browser-image-compression` (`Assistant/shrinkImage.js`: long edge 1568px, on the main thread, since its web worker loads the library from a CDN) and uploads it (`uploadAttachment.js`: `POST /api/assistant/attachments?name=` with the raw bytes, at most 2 MB and 4 per message; `Routes/AssistantAttachments.route.js` checks the bytes by the type the client sent: a text type must pass `isCsvText`, anything else the image sniff) before `chat.sendMessage({ text, files })`; a failed upload shows in the panel's alert and sends nothing. A message's file part holds only the URL `/api/assistant/attachments/<id>`, so chat requests and saved conversations stay small; `ImagePartRenderer.jsx` shows it (`toMuiMessages` makes the URL absolute); a click opens it in a new tab, so the service worker's `navigateFallbackDenylist` (`vite.config.js`) lets `/api`, `/mcp`, `/oauth` and `/.well-known` navigations through to the backend instead of answering with the app. The bytes are in table `assistantAttachment` (`querySql`, scoped to the user, no SSE events); a chat request claims its images for the conversation, deleting the conversation deletes them, and each upload deletes the user's unclaimed ones older than a day. Before the model call `withModelImages` (`Assistant/modelImages.js`, pure and unit-tested) takes the newest 4 attachments of the conversation, images or CSVs: an image becomes a `data:` URL (text for a model without vision), a CSV the text part `Attached file <name>:` and its text (for every model); the rest become `[File attached earlier: <name>]`, a missing one `[A file that is no longer available]`; the chat route refuses any other file URL. The GET sends `Cross-Origin-Resource-Policy: same-site` (the Vite dev server calls the backend on another port). The mock answers a message with images "I see N image(s)." and one with CSV files "I see N file(s)."; tests: `eb-backend/test/assistantImages.test.js`, the refusals in `specs/api.spec.js` ("assistant images"), and the last test of `specs/interactions.spec.js`.
- **First-time setup (guide):** plan in `docs/features/assistant/setup-guide.md`. `Assistant/guides/first-time-setup.md` is the procedure, written for the model (accounts with the statement's opening balance and start date, the transactions, a proposed set of envelopes the user agrees to, then envelopes, pay, `create_transactions`, Got Paid on each paycheque's date, a balance check). Like a Claude Code skill it is loaded only when needed: the read-only tool `read_setup_guide` (`tools/guides.js`, which reads the file once) returns it, and one line of the system prompt says to call it when the budget has no envelopes besides the built-in Available to Budget and Account Transfer or the user asks to set up or rebuild their budget. Over MCP the same text is the prompt `first-time-setup` (`registerMcpPrompts` in `mcp.js`). The empty chat's first suggestion is "Set up my budget", only while the budget has no envelopes of its own (`GET /api/assistant` returns `budgetEmpty`, `hasOwnEnvelopes` in `Category.queries.js`; the panel asks each time it opens). The guide suggests starter groups (Housing, Transportation, Everyday, ...). The mock answers "set up my budget" with a `read_setup_guide` call, then "Let's set up your budget.". Change the guide when a tool it names changes. What it relies on: accounts' `startingDate` (`POST`/`PATCH /api/account` and the account tools: the start transaction's date, default today, at most a day ahead of the server's date; a PATCH moves it, and the Accounts settings rows carry it), `got_paid` and `got_paid_preview` with an optional `date` (not after today), and `create_transactions` (1 to 100 rows; `vendorName` is matched to a vendor ignoring case, or created, `vendorIDsByName`; `createTransactions` checks every row with `transactionFromBody` and inserts them in one `transactionWrapper`; recorded as one undo step; the approval card's title adds the count, the in and out totals and the dates, computed in the browser, `importTitle.js`). The mock answers "import 2 transactions" with one `create_transactions` call.
- **Environment (backend `.env`; never commit a key).** `ASSISTANT_PROVIDER` is one of:
  - `anthropic`: `ANTHROPIC_API_KEY`; `ASSISTANT_MODEL` optional (default `claude-sonnet-5-5`). Adaptive thinking and prompt caching are on.
  - `openai-compatible` (OpenAI, Ollama, Azure's v1 endpoint, ...): `ASSISTANT_BASE_URL`, `ASSISTANT_MODEL` (required), `ASSISTANT_API_KEY` (optional; Ollama needs none).
  - `mock`: the scripted model for the e2e tests (the e2e backend sets it); it answers for every model, including ones added in Settings.
  - Unset or incomplete: no model comes from the environment; the assistant is off unless a model is set up in Settings.
  - `ASSISTANT_SECRET_KEY`: the master key for stored provider keys (above).
  ```
  # Azure OpenAI: its v1 endpoint takes the key the same way as OpenAI;
  # the model is the deployment's name
  ASSISTANT_PROVIDER=openai-compatible
  ASSISTANT_BASE_URL=https://my-resource.openai.azure.com/openai/v1
  ASSISTANT_API_KEY=...
  ASSISTANT_MODEL=my-gpt-deployment
  ```
- **Tests:** the mock answers "accounts" with a `list_accounts` call and "vendors" with `list_vendors`, then says how many items came back ("boom" fails); "add vendor <name>" calls `create_vendor` ("add vendors <a> and <b>" twice, in one step) and "delete vendor <id>" `delete_vendor` (the approval flow; "Done, the change was made." or, when denied, "Okay, I did not change anything."); everything else gets a canned line. The write tests are `assistant changes` at the end of `specs/interactions.spec.js`, a forged approval is refused in `specs/api.spec.js`. Each mock reply reports 5 tokens in and 5 out. Unit tests: `eb-backend/test/assistantModel.test.js`, `assistantSecrets.test.js`, `eb-frontend/src/Assistant/toMuiMessages.test.js`, `usage.test.js`; the provider and picker flow is the last test of `specs/interactions.spec.js`, the providers API (no inserts) is in `specs/api.spec.js`; API and page tests are tagged `@assistant` (`specs/api.spec.js`, `specs/pages.spec.js`, and the panel screenshots in `specs/responsive-screens.spec.js`). Don't assert on tool call IDs (they hold a timestamp).

### MCP server (part of the Budget assistant)

Plan and reasons: `docs/features/assistant/plan.md` ("MCP server"), spike: `docs/features/assistant/oauth-spike.md`. Off unless `MCP_ENABLED` is set (then `PUBLIC_URL` is required); when off none of its routes exist. `GET /api/assistant` reports `mcp`, which shows Settings' Connected apps tab.

- **Pieces** (`eb-backend/Assistant/`): `mcp.js` (`/mcp`, stateless `createMcpHandler`, bearer gate `requireBearerAuth` with `expectedResource`, `makeVerifier` checks the ES256 JWT locally; `registerMcpTools` registers the whole tool registry: `readOnly` gives `readOnlyHint`, every tool gets `scopeChallenge: requireScopes("budget:read")`, or `"budget:write"` when not `readOnly`, plus `destructiveHint` when `destructive`; `requireBearerAuth` has no `requiredScopes`, so the 401 names no scope and the client asks for the metadata's `scopes_supported`, both; `summary` is stripped before `run`; `ctx` is `{ sourceID: "assistant", today }` with `today` the server's local date, since an agent sends none), `oauth.js` (`oidc-provider` 9 at `/oauth`: PKCE, resource indicators with audience `${PUBLIC_URL}/mcp`, scopes `budget:read budget:write` and `offline_access`, client ID metadata documents and dynamic registration, 10-minute access tokens), `oauthAdapter.js` (MySQL adapter on the `oauthStore` table, migration 010), `oauthKey.js` (the ES256 signing key, made on first start and kept in `oauthStore`), `oauthRoutes.js` (`/api/oauth/*`, below), `mount.js` (`createMcpRouters()` and `startMcp()`).
- **Scopes:** a first connect asks for `budget:read budget:write` (Claude's clients don't come back for a larger scope after a 403, they say to reconnect; see `docs/features/assistant/plan.md`). The client's own per-tool permissions decide whether a change needs the user's OK. A token with only `budget:read` (a client that asks for that) lists every tool, but a write tool's call answers 403 `insufficient_scope`.
- **Mount order** (`index.js`): `/mcp` and `/.well-known/*` (including `/.well-known/oauth-authorization-server/oauth`) before the session middleware (bearer only, never the cookie); `/oauth/*` after it; `/api/oauth/*` behind the `/api` gate. The three routers are empty until `startServer` fills them.
- **Consent** is an SPA page, `/connect/:uid` (`Pages/Connect`), so helmet's CSP needs no change: the provider's interaction URL points at it, `GET /api/oauth/interaction/:uid` returns the client name and scopes (or, for the provider's login step, `{ redirectTo }`, since the app's session is the sign-in), `POST .../confirm` and `.../abort` answer `{ redirectTo }`, which the page opens. The provider's `_interaction` cookie has path `/` (`cookies.short.path`) so those API calls receive it. Settings > Connected apps uses `GET /api/oauth/grants` and `DELETE /api/oauth/grants/:id` (refresh tokens end at once; an issued access token lives out its 10 minutes).
- **Proxy:** the frontend's nginx and the Vite dev server pass `/mcp`, `/oauth` and `/.well-known/oauth-*` to the backend with the real `Host` (Vite: `changeOrigin: false`, since the backend builds the OAuth URLs from it). SWAG needs the same; see `docs/features/assistant/plan.md`.
- **Connect Claude Code:** `claude mcp add --transport http budget https://<host>/mcp`, then `/mcp` in Claude Code to sign in.
- **Tests:** `eb-backend/test/mcp.test.js` (registration, verifier), `specs/api.spec.js` ("MCP server"), and one real flow in `specs/interactions.spec.js` with `@modelcontextprotocol/client` (authorize, consent click, token, tools, Connected apps, revoke).

### SSE (Server-Sent Events)

- Backend: `tableInsert()`, `tableUpdate()`, and `tableDelete()` in `db/db.js` emit events automatically via `sendEvent(event, triggeringSessionID)`, where `event` is `{ type, table, data }`. Routes pass `req.eventSourceID` through to query functions rather than calling `sendEvent` directly (the parameter keeps its old name; it is the ID of the tab that made the change)
- The stream sends a `: ping` comment on connect and every 30 seconds (`Routes/Events.route.js`): a proxy closes a quiet stream (SWAG after 240 seconds), and the page clears its undo history whenever the stream reopens
- Frontend: Use `useSSEvents(tableApiRef, tableName, entityIdField, { isRemoved, fetchRow })` for DataGrid auto-updates. It merges insert and update events and removes the row for a `delete` event (a row in edit mode leaves edit mode first). Pass `entityIdField` (e.g. `"transactionID"`) for every grid: it matches incoming rows to existing ones and keeps their `gridRowID`. For soft deletes (Settings accounts and vendors), `isRemoved(eventData)` says an update means the row is gone, and `fetchRow(id)` supplies the full row when an update arrives for a row the grid doesn't hold (another session's undo bringing it back), since that event is only a partial row
- `MainLayout` owns the `EventSource` on `/api/events`; events skip the triggering tab to avoid echo (tabs of one browser share a session, so a session ID can't tell them apart), and received events trigger one router revalidation per burst (200 ms after the last event; grids apply each event at once through `useSSEvents`). The tab ID is a `crypto.randomUUID()` per page load (`src/utils/tabId.js`): `fetchWrapper` sends it as the `x-tab-id` header and the `EventSource` as `?tabId=`. `Middleware/eventSource.js` (mounted before the routes) sets `req.eventSourceID` to the header if it is a string of at most 64 characters, else `req.sessionID`; the events route stores the query value (same validation, same fallback) per client, and `sendEvent` skips the client whose ID matches. The value is client-supplied: use it only for echo-skipping. Events from `tableInsert`/`tableUpdate`/`tableDelete` are sent as soon as they run, except when given a `transactionWrapper` connection: those wait for the commit and are dropped on a rollback

### DataGrid

- Current UI dependencies are Material UI 9.5.0 and MUI X 9.17.0 (confirm `package.json` and `yarn.lock` before applying version-specific guidance). All `@mui/x-*` packages must resolve to the same version (check `yarn why @mui/x-internals`); two copies of the grid break its context, so bump them together.
- **MUI X plan:** the app uses MUI X Premium (Data Grid Premium, Date Pickers Pro and Charts Premium) only. Community support was removed; the `mui-x-community` branch keeps the last version where the app could switch to the free packages (`VITE_MUI_X_PLAN`, `yarn test:community`, `-community` baselines), so start from it if the app ever has to go back. Use Premium-only features (formulas, aggregation, row grouping, list view, `ChartsDataProviderPremium`, ...) directly.
  - `vite.config.js` aliases `#mui-x` to `src/MuiX/` (`dataGrid.js`, `datePickers.js`, `charts.js`, `gridBulkEdit.js`, `license.js`). Import everything from those modules (`import { useGridApiRef } from "#mui-x/dataGrid"`), never from `@mui/x-*` directly; each re-exports its whole package.
  - Premium's `DataGrid` export is a stub that throws; `#mui-x/dataGrid` exports `DataGridPremium` under the name `DataGrid`, which `StripedDataGrid` renders.
  - Pro and Premium grids do not paginate unless given `pagination`; `StripedDataGrid` passes it so every grid keeps its footer. Keep passing it, and the existing `autoPageSize` usages, as they are.
  - The app keeps Premium's default UI for now: a pivot button and an Excel entry in the export menu on the default toolbar (only the Dashboard grid uses it; grids with their own `slots.toolbar` are unchanged; MUI's undo and redo are off, see "Undo and redo"), draggable column headers, and extra column menu items (pinning, row grouping, aggregation, pivot).
  - **License key:** set `VITE_MUI_LICENSE_KEY` (in `eb-frontend/.env`, never committed) and `src/MuiX/license.js` calls `LicenseInfo.setLicenseKey()` before the first render. Without a key Premium still works, but the grid shows a watermark and the console gets a `console.error` ("MUI X: Missing license key").
  - In development the license check also sends an anonymous telemetry event to `x-telemetry.mui.com`; opt out with `muiXTelemetrySettings.disableTelemetry()` (exported by `@mui/x-license`) or `globalThis.__MUI_X_TELEMETRY_DISABLED__ = true`. The e2e fixture sets the global.
  - The Premium build adds about 1.3 MB of JavaScript, mostly `exceljs`, which is only fetched for Excel export but is still precached by the service worker.
- Use MUI X Data Grid v9 with custom columns from `Components/CustomColumns/`
- Custom edit cells in `Components/CustomEditCells/`
- Use `StripedDataGrid` wrapper for striped rows
- **Row selection and bulk delete** (on Transactions and Envelope Transfer; plan in `docs/features/bulk-edit.md`): give the grid `checkboxSelection` and `checkboxSelectionVisibleOnly` (the header checkbox then selects the visible page only) and keep `disableRowSelectionOnClick`. Put `Components/DeleteSelectedButton.jsx` in the toolbar: hidden with no selection, a confirm dialog, props `onDelete(rows)` (async; throw and nothing is removed), `onError`, `itemName`/`itemNamePlural`, `undoable`; it clears the selection after a delete. It also opens the dialog on Delete or Backspace in a focused cell while rows are selected (a capture listener on the grid; not in a row being edited, and with nothing selected the keys keep MUI's clear-and-edit). For `onDelete` use `utils/deleteGridRows.js`: `deleteGridRows(rows, { apiRef, history, getRowId, isNewRow, removeMany, onChange })` sends one bulk request for the saved rows, records one `recordDeleteMany` step, stops edit mode on edited rows, removes the rows and calls `onChange` once. Backend: the table's `DELETE` takes `{ ids }` (validated with `parseIdList`) as well as `{ id }`, and deletes them with `tableDeleteMany` from `db/db.js` (one `transactionWrapper`, all or nothing, 400 if an ID is missing). `calcTableWidth` in `StripedDataGrid` adds the checkbox column (50px + 2) when `checkboxSelection` is set.
- **Bulk edit: fill handle and paste** (Transactions, desktop only; code in `src/MuiX/gridBulkEdit.js`, parsers in `Components/CustomColumns/pastedValueParsers.js`, plan in `docs/features/bulk-edit.md`, prototype findings in `docs/archive/prototypes/fill-handle.md`): cell ranges, dragging the fill handle, Ctrl+D (down), Ctrl+R (right) and Ctrl+V. To adopt it in a grid that already has `useUndoGrid`:
  1. `const bulkEdit = useGridBulkEdit(apiRef, history, { getRowId, isNewRow, onChange, onMessage })` (`onChange` refreshes dependent data, `onMessage` is `setSnackbar`), spread `{...bulkEdit.gridProps}` on the grid and wrap the grid's save: `processRowUpdate={bulkEdit.processRowUpdate(async (newRow, oldRow) => savedRowOrOldRow)}`. The wrapper replaces the `revalidate()` and `history.recordSave()` calls of the old `processRowUpdate` (a single edit still records one step and calls `onChange`; a fill or paste records one `history.recordSaveMany(pairs)` step and calls `onChange` once). `StripedDataGrid` hands `onProcessRowUpdateError` to the page when it sets one.
  2. Give every editable column a `pastedValueParser` (the grid serialises a cell with its `valueFormatter` and gives that text to it; fill and paste skip `preProcessEditCellProps`, so the parser enforces the edit cell's rules). `dateColumn`, `currencyColumn` and `categoryColumn(...)` already carry theirs; use `optionPastedValueParser({ options, idField, nameField, required, isAvailable })` for other ID columns, `booleanPastedValueParser()`, `textPastedValueParser`. A parser returns the value the edit cell would produce (a Luxon `DateTime` for dates, IDs for options, 0/1 for flags) or calls `rejectPastedValue(colDef, "reason")` (`utils/pasteRejections.js`) and returns `undefined`; the hook turns those into one snackbar ("3 values didn't apply: Envelope not found (2), ..."), together with rows that failed to save and pasted rows that don't fit on the page.
  3. The save for a row must send `null` (not omit the field) to clear a value, and PATCH, POST and the undo `save` must all take the same row shape.
  - It is on only with a fine pointer and a screen of `md` width or more (`useBulkEditAvailable`); elsewhere `gridProps` is empty and the grid is unchanged, with no cell selection or fill handle (touch needs another solution).
  - Rows are saved by the existing per-row PATCH, in parallel, one request per changed row; unchanged rows are skipped. There is no bulk endpoint: it would only add all-or-nothing saving (an undo applies its rows one by one and puts the finished ones back on a failure), at the cost of intercepting MUI's per-row `processRowUpdate`. Other open tabs get one SSE event, and so one revalidation, per row.
  - Fill and paste only reach the rows of the current page (MUI's limit; with `autoPageSize` the page is as tall as the window). A paste of more rows than fit says so; a drag cannot leave the page.
  - Rows being edited and new unsaved rows in a range are skipped with a message. Checked rows (bulk delete) are not a paste target: pasting several values with rows checked and no cell range is cancelled with a message (MUI would give them to the checked rows in an arbitrary order); a paste onto a range, fill and Ctrl+D ignore checked rows. Delete and Backspace are unchanged: with rows checked `DeleteSelectedButton` opens, otherwise MUI starts editing the focused cell with an empty value (it does not clear a range).
  - `StripedDataGrid` hides the fill handle on a cell that is being edited.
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
- References: [Toolbar](https://mui.com/x/react-data-grid/components/toolbar/), [Quick Filter](https://mui.com/x/react-data-grid/components/quick-filter/), [Data Grid performance](https://mui.com/x/react-data-grid/performance/), [v9 migration](https://mui.com/x/migration/migration-data-grid-v8/), [Grid migration](https://v7.mui.com/material-ui/migration/upgrade-to-grid-v2/).

- **List view on phones** (on Transactions, the pilot, Envelope Transfer, `Pages/CatTransfer/Transfer*.jsx`, the Dashboard, `Pages/Dashboard/Envelope*.jsx` (its envelope dialog's "Move money here" opens `TransferEditDialog` without a grid), the Net Worth entries, `Pages/NetWorth/NetWorth*.jsx`, and Budget Config, `Pages/Settings/Budget*.jsx` (envelope and group dialogs, group headings as slim rows, no sort or search); plan and per-grid card ideas in `docs/features/list-view.md`): below 600px (`LIST_VIEW_BREAKPOINT` in `Hooks/useListView.js`, the Material UI `sm` breakpoint) a grid shows MUI X's list view, one card per row, and rows are added and edited in a full-screen dialog (list view has no inline editing, no column headers and no column-based toolbar panels). The same grid stays mounted, so `useSSEvents`, `updateRows`, undo history and paging keep working. To adopt it in a grid:
  1. `const { isListView, gridProps } = useListView(listViewColumn, { onRowClick, onCellKeyDown })` and spread `{...gridProps}` on the grid (it is `{}` on wider screens, so nothing changes there; never pass `listView={false}` or other props as `undefined`, which overrides MUI's defaults). `listViewColumn` is a constant `{ field: "listColumn", renderCell: ({ row }) => <Card row={row} /> }` (`Pages/Transactions/transactionListViewColumn.jsx`; keep it out of the card's file, which fast refresh wants to export components only). Row height is the hook's `LIST_VIEW_ROW_HEIGHT` (68, times the density factor). Give the card's root `height: "100%"` (so its lines sit in the middle of the row) and `px: LIST_VIEW_CARD_PADDING`, and the toolbar `px: LIST_VIEW_TOOLBAR_PADDING` in list view (both from the hook's module): card text and toolbar icons then start 15px inside the grid, in line with the balances panel above it. The card reads the names it shows from the loader's maps (`useLoaderData()`), see `Pages/Transactions/TransactionCard.jsx` (title and amount, then details and a chip). `StripedDataGrid` gives a grid in list view the full width (no column widths to size it by). Rows of different kinds can differ in height through `getRowHeight` in the hook's extra props (the Dashboard's group headings are 36px); its toolbar, `sx` and row click go there too. Keep what the card says in a pure function with unit tests, like `transactionCardText.js` (title: vendor, else memo, else envelope; details: date first, then envelope and account).
  2. Turn selection off in list view (`checkboxSelection={!isListView}`; bulk delete stays a desktop and inner-screen feature), set the initial sort for it (list view has no headers to click: Transactions starts sorted by date, newest first) and give the toolbar `Components/ListViewSortControl.jsx` (`options: [{ label, field, sort }]`, ticks the current sort model) instead of the Columns and Filters buttons.
  3. The toolbar's Add opens the dialog empty instead of adding an inline row; a tapped card (`onRowClick`, and Enter on a focused cell) opens it with the row.
  4. The dialog is `Components/RowEditDialog.jsx`, a generic shell (title at the top, fields as children, optional Delete below them, Cancel and Save in a bar at the bottom within thumb reach; while an on-screen keyboard is open the dialog fits the visual viewport, so the bar sits just above the keyboard): `onSave()` and `onDelete()` are async, the dialog closes when they resolve (not when `onSave` returns `false`, the owner's own field errors), and a thrown error stays as an alert. Mount it only while open, so the owner's field state starts fresh. `Pages/Transactions/TransactionEditDialog.jsx` is the example: it keeps the field values, validates them with the grid cells' rules, saves through the page's `saveTransactionRow`, updates the grid with `apiRef.current.updateRows`, records undo (`history.recordSave(savedRow, originalRow)`; for a new row give the grid row `newRow: false`, which keeps the green "new row" tint as on the desktop grid, and call `history.recordSave(gridRow, { newRow: true })` after `updateRows`, which records the "created" step) and calls `onChange` (revalidate, once). Deleting goes through the page's own delete function (`history.recordDelete`). Give an `Autocomplete` a `value` object that stays the same between renders (`Hooks/useStableOption.js`): it replaces what is typed in its field with the selected name whenever `value` is a new object, and the loader's options are new objects after every revalidation. Amounts use `Components/AmountField.jsx` (formulas, a sign flip button, `parseAmount` from `utils/amount.js`); dates use `DatePicker` from `#mui-x/datePickers` (MUI picks the modal or the popover picker from the pointer type; the tests see the popover).
  5. `Transactions.jsx` needs only: the hook and its spread, `dialogRow` state (`undefined` closed, `null` new, else the row), the toolbar's `isListView`, and the dialog element at the end.
  6. Not covered in list view yet: Split (a row action; use the desktop or inner grid), bulk delete, the Columns and Filters panels. List view's quick filter, Add, Undo/Redo and CSV export work as on the grid.
  7. **Layout breakpoints by the page's width.** A page or grid decides its layout with `usePageMediaQuery("up" | "down", "bg")` (`Hooks/usePageMediaQuery.js`) instead of `useMediaQuery(theme.breakpoints...)`: it compares the breakpoint with the width of `MainLayout`'s `<main>` (measured with a `ResizeObserver`, `observePageWidth`), the room between the left sidebar and the assistant's drawer, so widening either moves the Accounts panel above the page and switches grids to list view as narrowing the window would. The top bar's Dashboard toggle for the Accounts panel uses it too. `AssistantPanel` still publishes its drawer's width (`Assistant/assistantDrawerWidth.js`) for `RightSidebar`, whose paper sits left of the drawer. Leave the app's chrome (top bar, left sidebar, `MainLayout`), the assistant itself and full-screen dialogs on `useMediaQuery`; responsive `sx` values stay window-based.

### Undo and redo

One history for the whole app (plan and reasons: `docs/features/global-undo.md`), in `src/Undo/`, kept while moving between pages. The Undo and Redo buttons are in the top bar (`Undo/UndoTopBarButtons.jsx`, tooltips name the step: "Undo edit transaction") and Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y work anywhere except in a text field (the browser's own undo), in a modal dialog, or where a grid already handled the key. After a step the loaders are revalidated once and the snackbar says what happened ("Undid: delete 3 transactions"); the page doesn't change. `StripedDataGrid` sets `historyStackSize={0}`, which turns MUI's own history off for every grid.

- `undoStack.js` (plain module, read with `useSyncExternalStore`): `push(step)`, `undo()`, `redo()`, `clear()`, `dropStale(event)`, at most 50 steps, one step at a time (a call while one runs does nothing). A step that fails (network, 5xx) stays for a retry; one the server refuses with a 4xx is dropped with a message. Unit tests are beside it.
- A step is data: `{ resource, kind, data: { entries } }`, with kinds `edit`, `create` and `delete`; a fill, paste, bulk delete or Got Paid is one step with several entries, applied all or nothing (a failure part-way puts the finished rows back). An edit stores only the fields it changed (dates compared normalised: a Luxon `DateTime` equals its ISO date string) plus a snapshot of the saved row, and undo starts from the open grid's current row, so nothing else is overwritten.
- **A resource** is one table: `Undo/resources/<table>.js` holds the page's API functions (moved out of the page) and `defineUndoResource(table, { idField, ignoreFields, save, restore, remove, removeMany?, labels: { one, many } })`; `save(row)` PATCHes, `restore(row)` POSTs the row back under its old ID (the backend's POST must accept it; an ID in use is refused with 400), `remove(row)` DELETEs, `removeMany(rows)` is one all-or-nothing request. The name is the table's name in SSE events (`categoryTransfer`, `netWorth`, ...). Register it by importing the file in `resources/index.js`, which `src/index.jsx` imports at start: pages load lazily and a step must run while its page isn't open. Registered: transaction, categoryTransfer, netWorth, account, vendor, category, catGroup, netWorthCategory, accountNetWorth.
- **A grid** calls `const history = useUndoGrid("transaction", apiRef, { getRowId, isNewRow })`. While mounted it shows undone and redone rows (update, re-insert at the old index, remove, focus); with the page closed nothing needs showing, since rows are fetched when a page opens. The page records what the user did, after it was saved: `history.recordSave(savedRow, originalRow)` from `processRowUpdate` (an edit, or a new row's first save), `recordDelete(row)` just before a saved row is removed, `recordDeleteMany(rows)` before several are (`deleteGridRows`), `recordSaveMany(pairs)` after a fill or paste (`useGridBulkEdit`), `recordAdd(rows)` after several saved rows were added at once (Got Paid). Unsaved new rows are skipped. Pages pass no `onChange` or `onError` for undo: the top bar revalidates and reports errors.
- Give the grid its own rows: `const [tableData] = useState(loaderRows)` and `rows={tableData}`, kept current with `updateRows` (saves, deletes) and `useSSEvents` (other sessions); don't pass the loader's rows straight to `rows` (a revalidation that started before an undo could put the old row back). Where loader data must reach the grid (Net Worth re-applies it when its items change), use `apiRef.current.setRows`. For a large table also keep the rows out of revalidation: the page module exports a `rowsLoader` next to its `loader`, `Routes/index.jsx` puts it on a parent route with `shouldRevalidate: keepRows` and an ID from `routeIds` (`Routes/routes.jsx`), and the page is that route's index child, reading the rows with `useRouteLoaderData(routeIds.…)` and the lookups with `useLoaderData()`. Rows that arrive after load (Got Paid, SSE inserts) are appended, so a paged grid sorted only by `newRow` would show them last: Envelope Transfer gives its hidden `newRow` column a `sortComparator` that orders like the server (date, then ID, newest first, new rows on top).
- **Other tabs' changes:** `MainLayout` passes every SSE event to `dropStale`, which removes only the steps touching that table and ID (the event's `data[idField]`; soft deletes count). A reconnect of the event stream may have missed events, so it clears everything, and so does signing out or the session expiring. The history isn't kept across a reload. Later: a 409 check in the backend would make that safe.
- **Own step kinds:** an action that isn't a plain row change adds a kind to its resource: `kinds: { split: { verb, undo(resource, data), redo(resource, data), touches(data) } }`. `data` is whatever the page pushes (`push({ resource, kind: "split", data })`); `verb` names it in labels ("Undid: split transaction", plus a count if `data.entries` exists); `touches(data)` returns `[{ table, id }]` with server IDs, so `dropStale` drops the step when another session changes any of those rows, in any table. A kind may use the row helpers `editRows`, `restoreRows` and `removeRows` from `undoResources.js` and must be all or nothing (put back what it did if a later part fails). Examples: `split` in `resources/transaction.js` (the original's amount halved plus a new row, saved at once, one step) and `deleteMoved` in `resources/category.js` (an envelope deleted with its balance moved to Available to Budget; the `DELETE category` response carries `transferID`, undo restores the envelope and deletes that transfer, redo deletes the envelope again, which makes a new transfer whose ID the step takes over).
- **Covered:** edits, deletes, added rows, bulk edits and bulk deletes and Got Paid on Transactions, Envelope Transfer, Net Worth entries, Accounts, Vendors and Budget Config's envelopes (also the delete that moves the balance), a split on Transactions, group adds, renames and deletes (the `catGroup` resource: `DELETE /api/category/group` takes `{ catGroupID }` and refuses a group that still has envelopes, 400, or doesn't exist, 404; envelopes only marked deleted are taken out of it first; the POST takes an optional `catGroupID` to bring a deleted one back, an ID in use is 400; Budget Config shows a Delete group action on a header with no envelopes under it, and the assistant has `delete_envelope_group`) on Budget Config and the Dashboard, and the Dashboard's envelope edits, adds and deletes (grid and phone dialog; its rows have a stable `gridRowID`, the grid's `getRowId`) and "Move money here" (no transfer grid is open, so it records `push({ resource: "categoryTransfer", kind: "create", ... })` itself and the top bar's revalidation refreshes the balances). The Net Worth settings (an item's add, edit and delete; an account's "in net worth" switch, the `accountNetWorth` resource, since `account` saves a whole row) record `push(...)` steps themselves, since the dialog is no grid; a deleted item comes back under its old ID (the POST takes `netWorthCatID`; an item only marked deleted is un-deleted). The budget assistant's changes are steps too (see "Budget assistant"). **Not covered:** anything else that changes rows without these recorders, and on purpose Settings > Users (removing a user, links, passkeys: a removed user's passkeys can't be restored).
- Adding a page: a resource file (above), `useUndoGrid` and the recorders, tests in `specs/interactions.spec.js` using the top bar's buttons, and re-recorded snapshots (`yarn test:update`).

### MUI X Charts

- Import charts from `#mui-x/charts` (see "MUI X plan" under DataGrid). On Premium it re-exports `@mui/x-charts-premium` plus the Community exports its entry point leaves out (`ChartsWrapper`, `ChartsContainer`, ...). `@mui/x-charts-premium` includes everything in `@mui/x-charts-pro`, but is not a strict superset of either entry point. Premium also keeps the Community `ChartsDataProvider`: `ChartsDataProviderPremium` drops the keyboard navigation plugin from its defaults, which removes the chart's `status` region and keyboard focus. Use it by name, and check keyboard navigation, where a chart needs Premium features.
- Use the `Charts*` component names (`ChartsContainer`, `ChartsDataProvider`); the old `Chart*` names were removed in v9. Use `ChartsContainer` when all children are SVG chart elements.
- Since v9 the chart SVG is `aria-hidden` (a `status` region handles keyboard navigation), line series' legend items show their mark shape, and the tooltip renders inside the chart container.
- `ChartsLegend` is an HTML component. When a chart includes a legend, compose `ChartsDataProvider`, `ChartsWrapper`, `ChartsLegend`, and `ChartsSurface`, keeping the legend inside the provider but outside the SVG surface. Use `ChartsWrapper`'s `legendPosition`, `legendDirection`, and `hideLegend` for layout; `hideLegend` only changes the layout, so also stop rendering `ChartsLegend` to hide it.
- `ChartsLegend.direction` accepts `"horizontal"` or `"vertical"`; it is not a CSS `flex-direction` value. Long horizontal legends can consume the chart's drawing width, so check the SVG's rendered dimensions.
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

### Authentication

Plan and reasons: `docs/features/login-and-users.md`.

- Passkeys via `@simplewebauthn/server` (`Services/passkey.service.js`: options, the checks of the browser's answers, the pending challenge in the session, refused after 5 minutes) and `@simplewebauthn/browser` (`Pages/Login/passkeyCeremonies.js`). Every passkey is discoverable (`residentKey: "required"`), and the credential ID (`publicKeyCredential.externalID`) is unique. Passkey rows are written with `querySql` (`db/queries/Passkey.queries.js`), so no SSE event carries them
- **Sign-in** (`Pages/Login/SignInForm.jsx` in the modal `Login.jsx`): each time the screen opens it tries one usernameless prompt by itself (`POST /api/login/passkey/options` with no email: empty `allowCredentials`); a refusal of that try (`NotAllowedError`) is silent and changes nothing on screen, then the email field (`autocomplete="username webauthn"`) offers passkeys through autofill (`useBrowserAutofill`). The focused "Sign in with passkey" button and the email path ("Continue": `{ email }`, which lists that user's passkeys; an unknown email gets none) start a prompt of their own. `passkeyCeremonies.js` sends every options and verify request through one queue and lets only the newest attempt run (the session holds one challenge). `POST /api/login/passkey/verify` finds the passkey by its ID, checks a returned user handle against the stored one (it may be missing only on the email path), then the signature and counter; any failure is 401 "Passkey not recognised". It answers `{ success, userEmail }`; the browser keeps the name in `localStorage` (`lastSignInName.js`) to fill the field next time. The session also gets `passkeyID`, the passkey it signed in with
- **Registration of the first account:** `GET /api/register/open` (public) answers `{ open }`, true only while the `user` table is empty; `Login.jsx` asks each time it opens and then shows `PasskeySetup.jsx` (steps: a name, a passkey, the budget) instead of the sign-in form, which waits for the answer before its automatic try. `POST /api/register/passkey/options` (`{ email }`) and `/verify` refuse with 401 once a user exists; the verify re-checks inside a `transactionWrapper` with the table locked
- **Your passkeys** (the last section of Settings > Users, `Pages/Settings/PasskeySettings.jsx`; `Routes/Passkeys.route.js` behind the gate; the account menu's "Your passkeys" links there): `GET /api/passkeys` (`{ passkeyID, name, created, lastUsed, backedUp, current }`, own passkeys only; `current` is the session's `passkeyID`), adding one with `POST /api/passkeys/options` and `/verify` (the user's existing WebAuthn user handle, `excludeCredentials` of their passkeys; the verify body may carry `credentialName`), `PATCH /api/passkeys/:id` (`{ credentialName }`, `passkeyFromBody`: up to 64 characters, blank is `null`) and `DELETE /api/passkeys/:id` (`deletePasskey` locks the user's passkeys and refuses the only one with 400; then `endPasskeySessions` signs out the other sessions that signed in with it and `closeSessionStreams` ends their streams; it answers `{ passkeyID, rpID, userHandle, credentialIDs }`, which the page passes to `signalAllAcceptedCredentials`, best effort, so a password manager can hide the removed passkey). Migration 019 adds `credentialName` and `credentialBackedUp` (synced; set at registration and refreshed at each sign-in); a new passkey's creation counts as its last use. Another user's passkey or an unknown ID answers 404
- Passport only keeps the session (`Services/passport.service.js`, `req.login`); `deserializeUser` reads the user from the database each request, so a removed user's session stops working at once
- **Users and one-time links** (Settings > Users, `Pages/Settings/UserSettings.jsx`, `UserLinkDialog.jsx`; `Routes/Users.route.js`; one shared budget, users are members of the household): any signed-in user can list users (`GET /api/users`: `{ userID, userEmail, createdAt, passkeys, lastSignIn, you }`), remove another one (`DELETE /api/users/:id`; yourself is 400, so the last user stays; `removeUser` locks every user row first, since a `user` table with no rows reopens registration; the cascades remove the user's passkeys, links and assistant data, `deleteOAuthRows` their MCP grants and tokens in `oauthStore` by `accountId`, then `endSessions` deletes their rows in express-mysql-session's `sessions` table and `closeUserStreams` ends their event streams), and make links: `POST /api/users/invites` (`{ userEmail }`, `inviteFromBody`; 400 if the name has an account or an open invite) and `POST /api/users/:id/reset` (not yourself; replaces that user's open reset link), both answering `{ linkID, token, expires }`; `GET /api/users/links` lists the open ones and `DELETE /api/users/links/:id` cancels one. Table `passkeyLink` (migration 018, `db/queries/PasskeyLink.queries.js`): the token is 32 random bytes in base64url, only its SHA-256 is stored (`utils/linkToken.js`), invites last `INVITE_HOURS` (24) and reset links `RESET_HOURS` (1), compared with the database's `NOW()`. The page builds the URL `<origin>/link#<token>` (`linkUrl.js`): the fragment never reaches a server. `/link` (`Pages/PasskeyLink`, a top-level route outside `MainLayout`) reads and removes the fragment, asks `POST /api/link/info` (`{ token }`: 400 malformed, 404 `linkInvalid`, 410 `linkUsed`/`linkExpired`, else `{ kind, email, createdBy, expires, signedInAs }`) and makes the passkey with `POST /api/link/passkey/{options,verify}` (public, rate limited): verify marks the link used with a conditional `UPDATE` (`useLink`: single use even when two tabs race) in the transaction that adds the user (invite) or the passkey (reset, with the user's existing user handle), and a reset then deletes the user's other passkeys and OAuth rows and ends their sessions and streams. The MCP token verifier (`makeVerifier`'s `userExists`) and `findAccount` in `Assistant/oauth.js` refuse a removed user
- `authRateLimiter` (`AUTH_RATE_LIMIT` per IP per 15 minutes, default 100) guards `/api/login/passkey/*`, `/api/register/passkey/*` and `/api/link/*`
- Any 401 from `fetchWrapper` (so loaders too), except the `login/*` and `register/*` calls, runs the handler `MainLayout` registers with `setSignedOutHandler` (`utils/api.js`): it opens the sign-in dialog, which closes the event stream, and signing in revalidates the page the user was on. A refused event stream asks `/api/user`, whose 401 does the same. The route `Error` page renders nothing for a 401
- MySQL-backed sessions with 1-week cookie max-age
- All `/api/*` routes gated by `req.isAuthenticated()` middleware
- Public routes in `Auth.route.js` (mounted before the auth gate): `/api/login/passkey/{options,verify}`, `GET /api/register/open`, `/api/register/passkey/{options,verify}`, `/api/link/info`, `/api/link/passkey/{options,verify}` and `POST /api/logout`
- The session cookie is `sameSite: "lax"` and `secure: "auto"` (HTTPS only when the request came in over HTTPS), and the backend parses JSON bodies only: no `urlencoded` or multipart parser, since those are what another site's form can post without a CORS preflight. Keep state-changing routes off `GET`
- E2e: the screen's automatic try is answered at once by the virtual authenticator, so `signIn(page, open)` (in `tests/support/passkey.js`) waits for it, and tests of the button or the email path open the screen with an empty authenticator (`hidePasskey` saves and removes the passkey) and use `signInWithButton`

### Environment Variables

**Backend (.env):** `PORT`, `CORS_ORIGIN` (comma list), `SESSION_SECRET`, `MYSQL_*` keys, `NODE_ENV=development` for morgan logging; optional `RATE_LIMIT` (requests per IP per 15 minutes, default 5000; the e2e backend sets 100000); optional `AUTH_RATE_LIMIT` (the public sign-in routes' requests per IP per 15 minutes, default 100; the e2e backend sets 100000); optional `ASSISTANT_*` and `ANTHROPIC_API_KEY` (the budget assistant, see "Budget assistant"; off when unset); optional `MCP_ENABLED` (any value turns the MCP server on) with `PUBLIC_URL` (the app's public origin, `https://host`, required then; `OAUTH_REGISTRATION_LIMIT` is the dynamic registrations per IP per hour, default 30); optional `WEBAUTHN_RP_ID` (defaults to the first `CORS_ORIGIN` hostname) and `WEBAUTHN_RP_NAME` (defaults to `Envelope Budget`)
**Frontend (.env):** `VITE_APP_BACKEND_URL`, `VITE_APP_BACKEND_PORT`, `VITE_APP_PORT`; optional `VITE_MUI_LICENSE_KEY` (MUI X license key; never commit one, and like any `VITE_` variable it ends up in the bundle)
**Root (.env):** Used by the docker-compose files (`VITE_APP_PORT`, `BACKEND_PORT`, `MYSQL_*`, etc.); they also pass `VITE_MUI_LICENSE_KEY` to the frontend image build as a build arg (optional). The compose files pass the backend only the variables they list (the `.env` file isn't in the image): a new backend variable must be added to the `backend` environment of `docker-compose.yml`, `docker-compose-prod.yml` and `docker-compose-localDb.yml` as `NAME: ${NAME:-}` (the backend treats an empty value as unset), and set in the stack's variables in Portainer; the assistant's, MCP's and the rate limits' are there

**Self-hosting** (plan: `docs/ops/self-hosting.md`): `README.md` is for someone installing the app, `docs/user/guide.md` (screenshots in `docs/user/images/`, taken from the demo data) for someone using it. A self-hosted install runs `docker-compose-localDb.yml` (MariaDB 12.0.2 in the stack, defaults for everything but `SESSION_SECRET` and `MYSQL_ROOT_PASSWORD`, only the frontend's port published) with the root `.env` that `scripts/setup.sh` makes from `.env.example` (random secrets; it never overwrites an existing `.env`). `eb-backend/.env.example` and `eb-frontend/.env.example` are for development. A new variable goes in `.env.example` too, and a change to setup is checked from a fresh `git clone` with only the README's commands. `.dockerignore` keeps `.env*` out of the images.

### Docs

`docs/README.md` is the index and `docs/status.md` the board (active, next, backlog, parked, done). Folders: `user/` (guide, screenshots), `ops/` (self-hosting, deploy), `features/` (design docs of what is built, kept for the reasons), `plans/` (not built yet), `archive/` (prototypes, QA passes, reviews). A new plan goes in `plans/` with a `**Status: …**` line under its title; when it ships, move it to `features/`, update the line, and update `status.md` in the same commit. Keep how-it-works text in this file, not in a plan.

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
    Theme/          - MUI theme
    Assets/         - Static images
    utils/          - Utilities (api.js, common.js)

tests/
  specs/            - Playwright specs (pages, interactions, login, responsive layout and screens)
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
- `tests/playwright.config.js` starts a fresh in-memory MariaDB 12.0.2 container (`eb-test-mysql`, port 13306; the same version as the dev and prod database, whose strict mode rejects values MySQL accepts, e.g. a timestamp with an offset in a `DATE` column), the backend (13003) and the Vite dev server (13000), so tests can run alongside a dev environment. `TEST_PORT_OFFSET=N` (default 0) shifts the three ports by N and suffixes the container name, `.auth`, `.preview-dist`, `test-results` and `playwright-report` with `-N`, so two checkouts (or two runs) can run the suite at the same time: e.g. `TEST_PORT_OFFSET=10 TEST_WORKERS=2 yarn test`. Memory is the limit (each run is a MariaDB, a backend, Vite and up to `TEST_WORKERS` Chromiums), so use fewer workers when running two. Use a different offset per checkout; two runs with the same one would clash. The dev server is used because React and MUI only report prop, key and deprecation problems in development builds.
- "Today" is pinned to `TEST_NOW` (2022-12-20) in `support/config.cjs`: in the browser via `page.clock`, and in the backend via the `support/fixed-clock.cjs` preload (Luxon and the database's `NOW()`/`CURDATE()`). `fixtures/seed.sql` is dated around it.
- Import `test`/`expect` from `support/test.js`. It fails a test on uncaught page errors, any `console.error`, or an `/api` response of 400 or above. Use the `allowedProblems` regex option for expected ones and comment why.
- Projects run in two phases. After `setup` (seed, register the only user and save its passkey and session), the read-only projects run side by side on `TEST_WORKERS` workers (default 4; `TEST_WORKERS=1` on a busy machine): `pages` (key values, exact ARIA snapshot and screenshot per page; fully parallel), `screens-*`, `layout-*` and `login`. `interactions` (edits; serial in one worker) starts only when all of them are done: it edits the data (SSE would revalidate pages still open elsewhere), and it and `login` both sign in with the saved passkey, whose signature counter must keep increasing. A test that loads many pages needs `test.slow()`, since the 30s timeout is tight when workers share the CPU.
- Every test carries a tag (the `tag` option of `test()` and `test.describe()`, so titles and snapshot names don't change) for the page it covers: `@dashboard`, `@transactions`, `@envelope-transfer`, `@net-worth`, `@account-reports`, `@settings` (Budget Config's formulas also carry `@budget-formulas`, to run them alone), `@login`, `@assistant` (the budget assistant's panel, API and screenshots), `@mcp` (the MCP server and its OAuth flow; the e2e backend runs with `MCP_ENABLED`, so Settings has a Connected apps tab), `@portfolio` (the Portfolio's API, ledger and Net Worth link; the interaction tests build on each other in order, from the seed alone), `@layout` (navigation, top bar, error page; every check in `responsive-layout.spec.js` also has it). A test may have several; give new tests one. `TEST_TAGS` runs only the tests with one of the given tags, joined with `|` or `,` (`TEST_TAGS='@transactions|@net-worth'`). It filters every project except `setup`, so dependency projects are filtered too (the CLI's `-g` doesn't do that). Use it after changing one page; the `interactions` tests run in file order and each starts from the previous one's state (e.g. the net worth ones build on each other, and "net worth settings" is part of `@net-worth`), so tag a test with its page only if every earlier test of that page it needs carries the tag too. Run `yarn test:quick` for changes that touch several pages and `yarn test` before a push.
- Responsive coverage runs before `interactions`, one project per screen size from `support/devices.cjs` (touch sizes use `isMobile` and `hasTouch`; every project renders at a device pixel ratio of 1 because layout only depends on CSS pixels):
  - `layout-<device>` (`specs/responsive-layout.spec.js`, all 7 sizes: phone-360, cover, tablet, inner, laptop, desktop and desktop-max, which cover every MUI breakpoint and the app's own 600, 1050 and 1200px ones) checks that each page doesn't scroll sideways, that charts keep a usable size, and that every page is reachable from the navigation. Failing checks caused by a real layout defect are listed in `KNOWN_DEFECTS` at the top of the spec and run as `test.fail()`; remove the entry when a fix makes the check pass.
  - `screens-<device>` (`specs/responsive-screens.spec.js`, cover 480×1120, inner 875×971 and desktop 1986×1127) holds screenshot baselines under `screenshots/responsive-screens.spec.js/<device>/` for every page and the main overlays (navigation, envelope balances, dialogs, a row in edit mode). Use `--project=layout-cover` or `--project=screens-cover` to run one size.
- Registration is closed once an account exists. For another session, import the saved passkey with `addSavedPasskey`, sign in (`signIn`: the sign-in screen does it by itself), then `savePasskey` again so the signature counter keeps increasing.
- Known app bugs are listed in `KNOWN_ISSUES.md`; those with tests are marked `test.fail()`. When one starts passing, Playwright reports it; remove `test.fail()` and update `KNOWN_ISSUES.md`.
- `VITE_MUI_LICENSE_KEY` is not overridden, and the tests pass with or without a key.
- Without a license key, Premium logs the "MUI X: Missing license key" message with `console.error` and draws a watermark. `support/test.js` reports that one message as a warning (any other license problem still fails) and hides the watermark with an injected style (it has only inline styles, so it is matched by them), so ARIA snapshots and screenshots do not depend on the key. It also sets `__MUI_X_TELEMETRY_DISABLED__` so the development build does not post to x-telemetry.mui.com.
- With `checkboxSelection` a row's accessible name starts with "Select row" and its first `gridcell` is the checkbox (data cells start at `nth(1)`); in a row being edited `getByRole("checkbox")` also matches boolean cells, so name the one you mean. The `row()` helpers in `interactions.spec.js` and `pages.spec.js` allow the prefix.
- Screenshots are per platform (`-linux.png`) with a 20-pixel tolerance; ARIA snapshots are platform-independent. `support/screenshot.css` hides the app title (it differs between dev and production builds). Review the diffs in the report before running `yarn test:update`; a small icon change is only a few hundred pixels.

### Code Quality

- Run `yarn lint` before committing (both frontend and backend)
- Bump the app version before every push to `dev`, in the last commit of the push: `version` in `eb-frontend/package.json` (the Topbar shows it as `v…`). Use a patch bump (0.0.1) for anything that is not a big feature (fixes, internal changes, dependency bumps, docs, small additions), minor for big features, major for big reworks. The backend's `version` is unused; leave it
- Every push to `dev` redeploys the dev site and every push to `master` the prod site: `.github/workflows/deploy.yml` POSTs to that branch's Portainer stack webhook (repo secrets `PORTAINER_WEBHOOK_URL` for dev and `PORTAINER_MASTER_WEBHOOK_URL` for master, both `https://portainer.ourhippocampus.ca/api/stacks/webhooks/<uuid>`; `DEPLOY_TOKEN`, if set, is sent as SWAG's `X-Deploy-Token` header). It runs on the self-hosted runner on TrueNAS (`docker-compose-runner.yml`, labels `self-hosted, truenas`), because the router's banIP allowlist blocks GitHub's own runners; setup and reasons in `docs/ops/deploy-runner.md`. It can also be run by hand from the Actions tab
- No linting warnings allowed
- Use `asyncHandler` wrapper for all async route handlers
- Validate user inputs before database operations
- Centralized error handler in `Middleware/errorHandler.js`
- Frontend errors surfaced via route `errorElement` and snackbar
