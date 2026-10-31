# Known Issues

Bugs found while building the end-to-end tests (October 2026). None were caused
by the dependency upgrades. Where a test covers a bug, fixing it makes that
test start passing; remove its `test.fail()` or `allowedProblems` entry then.

## Functional

- **Unknown URLs show a blank page.** No route matches, React Router logs
  `No routes matched location`, and nothing renders, not even the error page.
  Test: `tests/specs/pages.spec.js` › "unknown routes show the error page".
- **Enter in a transaction's Memo cell doesn't save.** The row stays in edit
  mode and no request is sent. Clicking another row saves it. Enter in other
  cells (e.g. Amount) does end editing.
  Test: `tests/specs/interactions.spec.js` › "pressing Enter in the memo cell saves the row".
- **Got Paid's transfers don't appear until reload.** `CatTransfer.jsx` copies
  the loader data into state once (`useState(catTransfer)`), so revalidation
  doesn't refresh the grid, and SSE skips the session that made the change.
  Test: "Got Paid shows the new transfers without reloading".
- **Live updates don't start after signing in through the login dialog.**
  `MainLayout` opens the `EventSource` once on mount; while logged out it gets
  a 401, which EventSource never retries. Reloading fixes it.
  Test: "live updates work straight after signing in".
- **Every 401 shows as "401: Unauthorized".** `fetchWrapper` replaces the
  server's message for 401s, hiding e.g. "Sign in before registering another
  passkey" when registration is closed.

## Console errors (development builds only)

Both are allowed via `allowedProblems` in the "adding a transaction" test.

- **Amount edit cell Tooltip:** `CurrencyEditCell` wraps a `TextField` in a
  `Tooltip`; `TextField` applies focus handlers to its inner input, so MUI logs
  "The `children` component of the Tooltip is not forwarding its props
  correctly" when a new row focuses the Amount cell.
- **New-row autocompletes:** the Envelope, Account and Vendor edit cells start
  uncontrolled (value `undefined`) and become controlled when an option is
  picked, so MUI logs "A component is changing the uncontrolled value state of
  Autocomplete to be controlled".

## Display and accessibility

Captured as-is in the baseline screenshots.

- **Net Worth chart:** y-axis labels are truncated (`$60…`), the x-axis has no
  month labels, and the Net line isn't visible.
- **Got Paid button:** its Tooltip text replaces the accessible name, so screen
  readers announce "Requires $1,050.00 in Available to Budget" rather than
  "Got Paid".
- **Budget settings Frequency select:** the label isn't associated with the
  select, so its accessible name is the selected value (e.g. "Bi-Weekly").

## Lint suppressions to refactor

ESLint 10 with `eslint-plugin-react-hooks` 7 and `@eslint-react` flags these.
Each has an `eslint-disable-next-line` pointing here; fixing changes component
logic, so they were left for a separate change with the tests as a safety net.

- `react-hooks/set-state-in-effect`: state set from an effect instead of
  derived during render.
  - `CurrencyEditCell.jsx`: `result` could be a `useMemo` of `currentValue`.
  - `AccountReports.jsx`: `filteredAccounts` could be a `useMemo` of
    `accountSelect` and `accounts`.
  - `MainLayout.jsx`: `sidebarOpen` follows the `lg` breakpoint.
  - `Dashboard.jsx`, `BudgetSettings.jsx`: the grid's rows are resynced from
    loader data. `CatTransfer.jsx` lacks this, causing the Got Paid bug above,
    so fix them together.
- `@eslint-react/no-nested-component-definitions`: `CatTransfer.jsx` defines
  `TableToolbar` inside the page, so it's a new component type on every render
  (remounting the toolbar). Move it out and pass values through
  `slotProps.toolbar`, as `Transactions.jsx` does.

## Stale files

- `eb-backend/db/createTestData.sql` no longer matches the schema (e.g.
  `category` has an extra column). The tests use `tests/fixtures/seed.sql`.
- `docker-compose-localDb.yml` runs `yarn dev` for the frontend, but the
  frontend image now only contains nginx and the built files.
