# Sample budget mode

**Status: built (piece B of [getting-started-round-2.md](getting-started-round-2.md)), not merged yet. How it works now: [docs/code/sample-budget.md](../code/sample-budget.md). The open questions were answered with the recommendations.**

The real pages, running on a built-in sample household, so "Show me around" and the
Net Worth and Portfolio demos use the real app. **The one rule:** a request from sample
mode never reaches the server, and nothing from the real budget shows in the sample.

## 1. Entry and exit

Sample mode is decided **once per page load** and never changes while the page is
open. Entering and leaving both reload the page.

- `src/SampleBudget/sampleMode.js` (small, loaded with the app):
  - `isSampleBudget`: a constant, read at module load from `sessionStorage`
    (`sampleBudget = "1"`). Code checks it directly; it can't change, so no hook or
    subscription is needed.
  - `startSampleBudget(path = "/")`: sets the key and `location.assign(path)`.
  - `leaveSampleBudget(path = "/")`: removes the key and `location.assign(path)`.
  - The path is for the Net Worth and Portfolio demos (`/networth`, `/portfolio`); the
    welcome uses the default.
- **Why reload rather than switching in place:** the gate is a constant for the page's
  whole life, so no request can come from the "wrong" mode:
  - A grid row still in edit mode commits on focus-out after a timer. Switching in
    place, a sample edit could commit just after the switch and go to the **real
    server**. With a reload the page stays in sample mode until it is gone.
  - Nothing real stays in memory once in the sample: router data, grid rows (Transactions
    and Envelope Transfer keep their own and don't revalidate, `keepRows`), the
    assistant's mounted panel, the undo stack, in-flight requests.
  - The cost: about half a second of reload (the app's files come from the service
    worker, and the sample's loaders don't wait on the network), and a tour can't carry
    on in the same JavaScript. See open question 1.
- **Survives a reload:** yes, in this tab only (`sessionStorage`), with the banner, until
  Leave. A reload starts a fresh sample (changes made in it are gone; that's the
  promise on the banner). A new tab or closing the app comes back to the real budget,
  except Chrome's "Duplicate tab", which copies the key (the banner shows it).
- **Pages outside the budget leave it.** Loading `/login`, `/link` (an invite) or
  `/connect` (MCP consent) clears the key instead of reading it: those pages always
  talk to the real server.
- **Always a way out:** the banner at the top of every page, "You're looking at a sample budget.
  Nothing here is saved." (built tinted with the accent, not MUI's info blue), with **Leave** (`SampleBanner.jsx`, a dense MUI `Alert`). It scrolls with
  the page (open question 6). A full-height table subtracts the banner through
  `--page-header`, so grid pages still fit the window. Closing the app or opening a new
  tab also leaves it.

## 2. The one gate

In sample mode nothing calls `fetch` to the API. Every path I found:

| Path | Who uses it | In sample mode |
| ---- | ----------- | -------------- |
| `fetchWrapper` (`utils/api.js`) | every loader, every save, undo resources, most of Settings | Answered by the sample engine (`SampleBudget/engine.js`, lazy-loaded on the first call). It never reaches `fetchOrUnreachable`. A route the engine doesn't know throws an `ApiError` with a friendly message (§5) |
| `fetchOrUnreachable` | the assistant's chat stream and uploads, device copies' downloads, restore | **Throws** at once (`sample budget: no server`): a second lock for anything that skips `fetchWrapper` |
| `apiUrl()` | `restoreBackup.js` (raw `fetch` of `restore-status`), `ServerUnreachable.jsx` (raw `fetch` of `health`), `InstallUpdateDialog.jsx` (raw `fetch` of `updates`), `BackupSettings.jsx` (download `<a href>`), `toMuiMessages.js` (assistant `<img>`), the assistant transport's URL | **Throws** when called. Every one of them builds its URL at request or render time (the transport's URL is built at module load, but its `fetch` is `fetchOrUnreachable`) |
| `EventSource` `/api/events` (`MainLayout`) | live updates | Not opened (`signedIn && !isSampleBudget`). Its URL goes through `apiUrl("events")` too, so it can't open by mistake |
| The assistant (`AssistantHost`, its stream) | | Not rendered: the engine answers `GET assistant` with `enabled: false`, and MainLayout also checks `!isSampleBudget` |
| Device copies (`DeviceCopiesCheck`) | downloads backups into the browser | Not rendered in sample mode |
| Update notice, time zone `PATCH updates`, Update now | top bar | The engine's `GET updates` says no newer version and has a time zone, so none of these runs |
| Service worker | precaching, navigation fallback | Makes no `/api` requests (`/api/` is in `navigateFallbackDenylist`, no runtime caching). `checkForNewVersion` fetches `/sw.js`, the app's own file: allowed |
| `/login`, `/link`, `/connect` | sign-in, invites, MCP consent | Leave sample mode on load (§1) |
| Others searched for | `sendBeacon`, `WebSocket`, `XMLHttpRequest`, `useFetcher`, route actions, `useApi: false` | None in the app |

Real data never reaches the sample: the page makes no server request at all, and
the browser storage it reads holds preferences only (the colours' copy, privacy mode,
saved layouts, density).

**How it's proved** (e2e, tag `@sample-budget`): a test opens the app with the key set
(`addInitScript`), fails on **any** request whose path starts with `/api`, `/mcp` or
`/oauth` (built: recorded with `page.on("request")`; a `page.route` that aborted them
hung the Leave test), and visits every page and every
Settings section shown in sample mode, opens the sidebar, the Accounts panel and the main
dialogs, adds a transaction and runs Got Paid. The fixture already fails on console errors
and page errors, so a page that calls a route the engine doesn't know fails too. A new
page or a new call to the server is caught the first time this test runs.

## 3. The data

### The household

Canadian, from the first of the month 13 months ago up to today (the browser's date;
in tests the pinned `TEST_NOW`), built in `SampleBudget/household.js` from the same
recipe as `eb-backend/scripts/demoData.js`, with a fixed random seed:

- **Accounts:** Chequing, Savings, Cash (opening balances into Available to Budget).
- **Envelopes:** the five groups and 25 envelopes of `demoData.js`; pay every second
  Friday ($2,480). A few budgets are formulas (e.g. Groceries `=175*4`, Christmas
  `=50*12`), plain arithmetic whose stored result the generator writes, so Budget
  Config finds nothing to "update from formulas" (that would be a refused save).
- **Transactions:** rent and bills on fixed days, weekly groceries, gas, coffee, dining,
  the odd purchase; events by calendar rule, not fixed dates (Halloween, Black Friday
  and Christmas gifts, Boxing Day, Valentine's, a tax refund in late April, a summer
  trip, winter tires in October). The last two days' spending is pending. About 600
  rows (built: fewer than first guessed, plenty for the pages).
- **Envelope transfers:** every payday runs the sample's own Got Paid (the same function
  the engine answers `POST envelope-transfer/autoTransfer` with), plus Extra transfers
  (savings already set aside, covering overspending at a month's end). Built: the latest
  paycheque is given out too (with it waiting, the Dashboard was a wall of red), and Got
  Paid still offers the month's second half for a tour to press.
- **Net Worth:** an RRSP, the car and its loan, with month-end entries (built without the
  TFSA, which is the Portfolio's account and isn't linked).
- **Portfolio:** one investment account (a TFSA) holding two CAD ETFs (XEQT, VFV),
  monthly deposits and buys, quarterly dividends, daily prices (§3, portfolio).

### How the loaders' answers are made

| | **A. Compute in the browser** from the raw rows | **B. Record** real answers (a database filled by `demoData.js`) and shift their dates |
| - | - | - |
| Effort | Port about ten answers to JS: account and envelope balances, the Dashboard procedure, Got Paid (`AutoCatTrans.sql`), the two account reports, the Net Worth report (already JS on the backend), Settings' account list. About 300 lines, mostly sums | A recording script and a date shifter. Shifting is the hard part: monthly answers (Dashboard, reports) need whole-month shifts, daily data day shifts, so either the month's days don't line up or there are transactions after today. Every month the Dashboard can pick needs its own recording |
| Keeping up with the API | A **contract test** (API project) feeds the e2e seed's raw rows (from the API's own `GET` lists) into the sample's functions and compares their answers with the server's for the same date. A changed query or answer shape fails it at once | The recording goes stale silently, until someone re-records |
| Bundle (lazy-loaded) | The recipe and functions: about 10 KB gzipped. The data is generated on load (a few milliseconds) | About 500 KB of JSON (80 KB gzipped), precached by the service worker like every chunk |
| What a write can do | Everything shows it: a transaction moves its envelope, account, the Dashboard and the reports, and Got Paid fills envelopes, since every answer is worked out again from the rows | Only the edited list changes; balances, the Dashboard and Got Paid stay as recorded. In practice read-only |

**Recommendation: A for the budget, with one exception, the Portfolio.** Its answers
(snapshot, holding history, panel balances) come from about 900 lines of the backend's
portfolio code (`utils/portfolio.js` and the snapshot assembly in
`Portfolio.queries.js`). Porting that would duplicate it, and sharing it would mean
turning the backend module into ES modules. The Portfolio demo is read-only, its
answers are daily (a day shift is exact enough), and nothing else derives from it. So:

- `eb-backend/scripts/samplePortfolio.js` builds the sample portfolio's rows (activities,
  prices) for a fixed date, writes them into a **throwaway** database (the e2e MariaDB
  container setup, never the dev one), calls the backend's own `snapshot`,
  `holdingHistory` (all accounts and the one account) and `balances`, and writes
  `eb-frontend/src/SampleBudget/portfolio.json` with the date it was recorded on (about
  100 KB raw).
- `SampleBudget/portfolio.js` shifts every date in it by (today − recorded date) days.
- A test compares the recording's shape (the keys of the snapshot, its rows and the
  history rows) with the seed's live `GET portfolio`, so a changed answer fails it until
  someone re-records. Run the script again after a change to the snapshot.
- The sample's Net Worth items aren't linked to the Portfolio (open question 4).

`engine.js` returns a copy of each answer (`structuredClone`): loaders change what
they get (the Dashboard's loader splices headings into its rows). Sums are worked out
in cents, as the backend does.

## 4. Writes

Writes change only the in-memory rows, and every answer is worked out again from them.
They work for what the walkthrough needs:

- `transaction`: POST (and the undo's POST with an ID), PATCH, DELETE (`id` or `ids`).
- `envelope-transfer`: the same, and `POST envelope-transfer/autoTransfer` (Got Paid).
- `vendor`: POST (a new vendor typed in a transaction).

Each keeps only its table's columns (as `pickColumns` does; pages send grid-only
fields) and answers as the server does (`{ insertId }`, the created Got Paid rows). Cost
with approach A: about 80 lines. Every other write (envelopes, accounts, Net Worth
entries, colours, the getting-started flags, sign-out) is refused with an `ApiError`:
"That isn't part of the sample budget. Leave it (at the top of the page) to do this in
yours." Pages already show errors in a snackbar.

## 5. What's off, and how

| What | How (fewest touches) |
| ---- | -------------------- |
| Live updates (SSE) | `MainLayout`: the stream's effect skips sample mode |
| The assistant | Engine: `GET assistant` → `{ enabled: false, mcp: false }` (also hides Connected apps); `MainLayout` doesn't render `AssistantHost` |
| Undo and redo | The page starts with an empty history (a fresh load). Inside the sample they work against the engine, at no cost (open question 2) |
| The getting-started button | `MainLayout` doesn't render `GettingStartedFab` in sample mode |
| Device copies | `MainLayout` doesn't render `DeviceCopiesCheck` |
| Update notice, Update now | Engine: `GET updates` says nothing newer |
| Settings | `SettingsLayout`: only the Budget group in sample mode (Budget Config, Accounts, Vendors, and piece E's Net Worth section when it lands); their edits are refused. Users, Connected apps, Assistant, Display and Backups aren't listed; typed as a URL, their loader is refused and the section's error page shows the message |
| The user | Engine: `GET user` → a sample user ("Sample household") with the colours of this browser's copy (`readChoicesCopy`), so the theme doesn't change, and the getting-started flags set |
| Sign-out, colours, anything else that writes | Refused (§4) |

Saved table layouts stay shared with your own budget (a column hidden in the sample is
hidden in yours). It costs nothing and they're your preferences anyway.

## 6. Files

New, `eb-frontend/src/SampleBudget/`:

- `sampleMode.js`: `isSampleBudget`, `startSampleBudget`, `leaveSampleBudget`.
- `engine.js`: answers a `fetchWrapper` call: the route table (method and path to
  handler), reads, writes, refusals.
- `household.js`: the generator.
- `answers.js`: the computed answers, pure functions of the rows and today (also
  imported by the contract test).
- `portfolio.js` and `portfolio.json`: the recorded Portfolio and its date shift.
- `SampleBanner.jsx`.
- Unit tests: `answers.test.js`, `household.test.js` (the same data for the same day,
  nothing after today, no envelope left overspent at a month's end, formulas' stored
  results), `portfolio.test.js` (the shift).

Changed: `utils/api.js` (the gate), `Layout/MainLayout.jsx` (banner, SSE, assistant,
getting-started button, device copies), `Layout/SettingsLayout.jsx` (Budget group only;
`--page-header` includes the banner), `Routes/index.jsx` only if `/login`, `/link` and
`/connect` leaving the sample is best done there (else in `sampleMode.js` by path).
`eb-backend/scripts/samplePortfolio.js` (new). Tests: `specs/sample-budget.spec.js`
(new, run in the read-only `pages` project by widening its `testMatch`), with the contract
and shape tests (built there rather than in `specs/api.spec.js`, whose tests run beside
ones that change rows for a moment). Docs: a new area guide
`docs/code/sample-budget.md` and its row in AGENTS.md's table, the `@sample-budget` tag in
AGENTS.md's tag list.

Nothing in `Components/GettingStarted/`, `ColoursSection.jsx`, `MainTheme.js` or
`sections.jsx`. No new dependency.

## 7. Tests

- **Unit** (Vitest, `eb-frontend`): the answers on small hand-made tables (Dashboard
  month, balances with pending and hidden rows, Got Paid with paycheques left and
  Extra transfers excluded, the reports, Net Worth carrying entries forward), the
  generator, the date shift.
- **Contract** (built in `sample-budget.spec.js`, `@sample-budget`): the seed's rows through `answers.js`
  equal the server's answers, for every month of the seed's Dashboard, both balances,
  Got Paid on `TEST_NOW`, both account reports and the Net Worth report. Plus the
  Portfolio recording's shape. It reads only.
- **Page** (`sample-budget.spec.js`, `@sample-budget`): no request to the server on every
  page and section (§2), the banner on each, Leave brings the seed's budget back (and
  requests again), adding a transaction moves its envelope in the sidebar and on the
  Dashboard, Got Paid makes the transfers, a refused write shows the message, Settings
  lists only the Budget group. Screenshots of the Dashboard with the banner on cover,
  inner and desktop.

## 8. Effort (Opus)

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | The gate and the mode: `sampleMode.js`, `api.js`, MainLayout, SettingsLayout, the banner, an engine answering the main layout's calls, the no-request test on the Dashboard | 0.75 day |
| 2 | Household, answers, reads and writes, unit tests, contract test | 1.5 days |
| 3 | Portfolio recording script, `portfolio.json`, shift, shape test | 0.75 day |
| 4 | The full page test, screenshots, area guide, AGENTS.md | 0.5 day |

**About 3.5 days**, in the plan's 3 to 4.

## 9. Open questions (recommended answer first)

1. **Reload on entering and leaving?** **Yes (recommended):** the gate can't change
   while a page is open, which is what makes "never" hold. The tours then need a way
   to start a tour on the next load ("Show me around" starts the walkthrough after
   entering; "Show me how to add mine" starts a set-up tour after leaving). That belongs
   to the tour engine (piece A): a one-time `sessionStorage` value it reads on load.
   *Or* switch in place: smoother, but a delayed grid commit can reach the real server,
   and every route that keeps its own rows needs forcing to reload.
2. **Undo in the sample:** **works against the sample (recommended)**, no code, the
   history empty on entering and gone on leaving. *Or* off (hide Undo and Redo while
   in the sample: a touch in the top bar, which the orchestrator owns this round).
3. **Writes:** **transactions, envelope transfers, Got Paid and new vendors work;
   everything else is refused with the message (recommended).** *Or* read-only
   everywhere (then a tour can't show a transaction moving an envelope).
4. **Net Worth linked to the Portfolio in the sample:** **not linked (recommended)**,
   simpler. *Or* linked: the TFSA item gets its month-ends from the recording, so the
   demo shows investments arriving by themselves (about a quarter day more).
5. **The Portfolio recorded rather than computed:** **recorded (recommended)**, as in §3.
   *Or* make the backend's portfolio module an ES module both packages use (a change
   to the backend's money code, about a day more).
6. **The banner:** **scrolls with the page (recommended).** *Or* sticks under the top bar
   (always visible, but Settings' sticky list and Budget Config's sticky To Allocate
   then need its height added).

## Defaults I chose

- The latest paycheque is in but not given out (Got Paid is waiting). Changed after
  review: it is given out, and Got Paid offers the month's second half.
- Settings in the sample: the Budget group only, edits refused.
- The sample user is "Sample household", in this browser's colours.
- The e2e tests enter by setting the key before load. Once the welcome's "Show me
  around" calls `startSampleBudget`, one test also enters through it.
