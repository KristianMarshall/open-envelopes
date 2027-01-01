# Sample budget

The real pages running on a built-in household, for "Show me around" and the Net
Worth and Portfolio demos. **The one rule:** in sample mode nothing reaches the
server, and nothing from the user's own budget shows. Design and reasons:
[docs/features/sample-budget.md](../features/sample-budget.md).

Files: `eb-frontend/src/SampleBudget/` (`sampleMode.js`, `engine.js`, `household.js`,
`answers.js`, `portfolio.js` with `portfolio.json`, `SampleBanner.jsx`, unit tests
beside them), `eb-backend/scripts/samplePortfolio.js` (records `portfolio.json`).

## The mode

- Fixed for a page load. `sampleMode.js` reads `sessionStorage.sampleBudget === "1"`
  once, when it loads, into the constant `isSampleBudget`; code checks it directly.
- `startSampleBudget(path = "/")` and `leaveSampleBudget(path = "/")` set or clear the
  key and reload at `path` (`location.assign`). They are the only ways in and out.
  Settings › Display and updates has a button for the way in
  (`Pages/Settings/SampleBudgetSection.jsx`), for anyone who left too soon. A
  reload stays in the sample (a fresh one: changes are gone); a new tab doesn't.
- The getting-started demos come in and go out through them too: `tour.js` leaves
  the tour to run after the reload in its own one-time `sessionStorage` value
  (`tourAfterReload`; see "Tours" in [getting-started.md](getting-started.md)).
  The banner carries `data-tour="sample-banner"` for the tours.
- Leaving opens the getting-started checklist once the page is back:
  `leaveSampleBudget` also sets `sessionStorage.checklistAfterSample`, which
  `sampleMode.js` takes (reads and removes) as it loads, into the constant
  `checklistAfterLeaving`; `GettingStartedFab.jsx` starts open with it.
- Loading `/login`, `/link` or `/connect` clears the key: those pages always talk to
  the real server.
- `SampleBanner.jsx` is a chip in the top bar (Topbar renders it between the title and
  the icons): "Sample budget" and **Leave**, "Sample" and Leave below `sm`. It is outlined in
  the top bar's own text colour, so it follows the user's accent in light and dark; a
  tooltip and its `aria-label` say "You're looking at a sample budget. Nothing here is
  saved." Leave is a filled button in that text colour. It takes no room from the page, so full-height tables
  need no adjustment.

- **The public demo** ([public-demo.md](../ops/public-demo.md)) is a build with
  `VITE_DEMO=1`: `isDemo` makes `isSampleBudget` always true, with no way out. The
  banner says "Demo" and **Get it** (the website) in place of Leave (inside the store app
  it is **Leave**, back to the app's list of budgets), the refusal
  doesn't mention Leave, the look around starts on a first visit
  (`takeTourAfterReload` in `tour.js`) with its own ending (`demo` in `tours.js`), and
  the account menu has no passkeys or Logout.

## The gate

| Path | In sample mode |
| ---- | -------------- |
| `fetchWrapper` (`utils/api.js`) | Answered by `engine.js` (lazy-loaded), never `fetch`. A `useApi: false` call is refused |
| `fetchOrUnreachable`, `apiUrl()` | Throw the refusal: anything that skips `fetchWrapper` (the assistant's stream, device copies, restore, health, update, backup downloads) can't reach the server |
| The `EventSource` (`MainLayout`) | Not opened; its URL is `apiUrl("events")` too |
| `AssistantHost`, `GettingStartedFab`, `DeviceCopiesCheck` | Not rendered (MainLayout) |
| Settings | Only the Budget group (SettingsLayout filters by the group's title); its sections show the sample's rows, and their edits are refused. Another section typed as a URL shows its error page with the refusal |

The refusal is `sampleRefusal()`: an `ApiError` 403 with `errorCode: "sample"` and
"That isn't part of the sample budget. Leave it (at the top of the page) to do this in
yours." Pages show it like any API error.

A new page, or a new call to the server, needs either a route in `engine.js`'s
`ROUTES` or nothing (it is refused). The e2e test "every page shows the sample, and
nothing reaches the server" fails on any request to `/api`, `/mcp` or `/oauth` and on
the console error a refused loader causes, so add the page to its list.

## The data

- **The budget** (`household.js`, `buildHousehold(today)`): Chequing, Savings and Cash,
  25 envelopes in five groups (a few with formulas, stored as their result), a pay
  every second Friday, bills, groceries and the year's events by calendar rule, from
  the first of the month 13 months ago up to today (about 600 transactions; the last
  two days' spending pending). Every payday runs the sample's Got Paid, except
  this month's second (whatever the day, so Got Paid always has something to give out
  for the look around), and the bills start a month ahead, so the month shows its
  budgets with only a few envelopes overspent (most days two or fewer). Net Worth has an RRSP, the car and
  its loan, which works its balance out ("Loans"). A
  fixed random seed: the same day gives the same household.
- **The answers** (`answers.js`): the budget's GETs worked out from the rows, copying
  the backend's SQL (the views, `getDashboardTable`, `AutoCatTrans.sql`, the reports,
  the Net Worth report), in cents, with MySQL's rounding. Writes (below) change the
  rows, so every page shows them.
- **The Portfolio** (`portfolio.json`): a TFSA (XEQT, VFV), an RRSP (ZAG, RY, ENB) and a
  Non-registered account (SHOP, CNR, TD), recorded from the backend's own `snapshot`,
  `holdingHistory` (all accounts, and `accountHistories` by account ID, which
  `portfolio/holding-history?account=` answers), `balances` and `readAccounts`.
  `portfolio.js` moves every date in it on by the days since it was recorded, so its
  last day is today. It is read-only, answers the same snapshot whatever date the page
  asks for, isn't linked to the sample's Net Worth, and `POST portfolio/refresh`
  answers `{ failed: [] }`. A holding's price chart isn't recorded:
  `samplePriceHistory` works the prices out from its value and shares, and makes up
  the ones within a day.

## Writes

`engine.js` keeps the rows in memory for the page's life: `transaction` and
`envelope-transfer` (POST, PATCH, DELETE with `id` or `ids`), Got Paid
(`POST envelope-transfer/autoTransfer`) and `POST vendor`. Each keeps only its table's
columns and answers as the server does (`{ affectedRows, insertId }`, Got Paid's
rows). Undo and redo work against them. Every other write is refused.

## Keeping it in step with the server

- **After changing a budget query** (a view, a procedure, Got Paid's SQL, the reports,
  a list's order): run `TEST_TAGS=@sample-budget yarn test` in `tests`. Its test "the
  sample budget's answers match the server's" feeds the seed's rows through
  `answers.js` and compares every answer with the server's; change `answers.js` until
  it passes.
- **After changing what the Portfolio's GETs answer**, re-record `portfolio.json` (the
  test "the sample Portfolio's recording has the server's fields" fails until then).
  Use a throwaway MariaDB, never the dev database (the script reads no `.env` and
  refuses a database that has a portfolio):

  ```sh
  DOCKER_CONTEXT=desktop-linux docker run -d --rm --name eb-sample-portfolio \
    -p 13399:3306 --tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=sample mariadb:12.0.2
  cd eb-backend
  MYSQL_HOST=127.0.0.1 MYSQL_PORT=13399 MYSQL_USER=root MYSQL_PASSWORD=sample \
    MYSQL_DATABASE=sample node scripts/samplePortfolio.js
  DOCKER_CONTEXT=desktop-linux docker rm -f eb-sample-portfolio
  ```

  The script records on the latest weekday; then run the `@sample-budget` tests and
  the unit tests (`portfolio.test.js`).

## Tests

- Unit (`eb-frontend`): `answers.test.js`, `household.test.js`, `portfolio.test.js`,
  `sampleMode.test.js` (the mode, and the demo's).
- e2e, tag `@sample-budget`: `specs/sample-budget.spec.js` (in the read-only `pages`
  project; enters with `support/sampleBudget.js`, which also records requests to the
  server) and the two "sample budget" screenshots in `responsive-screens.spec.js`.
