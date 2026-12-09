# Known Issues

Bugs found while building and running the end-to-end tests. Where a test
covers a bug, fixing it makes that test start passing; remove its
`test.fail()` or `allowedProblems` entry then.

## Needs a decision

Nothing open.

Decided (2026-11-07): deleting an account with a balance takes it out of
Available to Budget, after the "Account Has Balance" dialog warns about it
(move or unbudget the money first); accounts aren't meant to carry debt, so a
negative starting balance stays blocked (debts belong on Net Worth); the date
edit cell's plain format is intended.

## Functional

- **An account's kind can't change once it's saved.** A budget account and an
  investment account live in different tables (transactions on one side, the
  Portfolio's ledger on the other), so Settings > Accounts locks Investment
  after the first save. Someone who forgets to tick it must delete the account
  and add it again. Found in the user's test of the Portfolio set-up tour
  (2026-12-08); round 3's tour points at Investment first and says how to undo
  it. A real fix would move the account and its history between the tables.
- **Escape within a moment of typing in a new grid row throws "No row with
  id".** The grid's text editor applies typing about 200 ms late (MUI's
  debounce); an Escape sooner removes the unsaved row first, and the late
  value then looks for it ("MUI X: No row with id #-1 found"). Found by the
  round-2 tour agent (2026-12-06) on a new envelope or account row; a person
  would have to be very quick. Tests pause before Escape, as before Enter.
- **A grid can log "No row with id" while a row is removed.** MUI X's
  `GridActionsCell` renders once more for a row that was just taken out
  (`MissingRowIdError` from `getRowParams`, logged with `console.error`).
  Seen once (2026-12-05) in the e2e test "a vendor the assistant deleted comes
  back with its ID, and goes again on redo" (Settings > Vendors, the redo
  removing the row again), which then failed on the console error; it passed
  in the runs before and after. Not yet traced to a cause in our code.
- **Deleting a group leaves its deleted envelopes with no group.**
  `deleteCategoryGroup` sets `catGroupID = NULL` on the envelopes in it that
  were only marked deleted. Since every envelope now needs a group (an
  envelope without one broke the envelope pickers on prod, 2026-11-25), undoing
  the delete of such an envelope is refused with a 400. Fix: move them to
  group 2 instead, or bring the group back on undo.
- **Budget Config: a group another session restores shows at the end.** An
  undo in another tab brings a deleted group back under its old ID, and this
  tab's grid appends its heading after the last group until a reload (envelopes
  moved under their group's heading since 2026-11-30, headings aren't).
- **An open event stream doesn't notice an expired session.** A tab left open
  keeps its stream after the session expires; the app signs out on the next
  401 (an API call, or the stream reconnecting).
- **A loader racing a sign-in can reopen the sign-in dialog.** A loader that
  started before signing in and gets its 401 after it calls the signed-out
  handler again. Narrow; not seen in practice.
- **Envelopes with a frequency from before Budget Config showed one.** Budget
  Config had no Frequency column until the Got Paid rework, but every envelope
  has a `timeOpID`. An envelope whose `timeOpID` isn't monthly (or empty) now has
  its budget read as that period's amount. Check Budget Config's Frequency
  column after upgrading.
- **The Portfolio's activity list may include deleted accounts' rows.** (From
  reading the code, not reproduced.) `snapshot()` reads every account's
  activities, so with "All accounts" the Activity tab can show a soft-deleted
  account's rows. The assistant's `list_portfolio_activity` leaves them out.
- **A page whose code fails to load is blank, not the error page.** Seen in
  the dev server (2026-12-01): an import of an icon that doesn't exist made
  `import("../Pages/Portfolio")` reject, and the page stayed empty with no
  error page and nothing in the console; the route's `lazy()` rejection
  doesn't seem to reach its `errorElement`. The same may happen when a
  chunk fails to download in production (a flaky network after an update).

## Display and accessibility

- **The balances panel sometimes slides the wrong way on the Fold's inner
  screen.** On a real Galaxy Z Fold 7 inner display (875px wide, where the
  accounts and envelopes panel is a drawer), it mostly slides out the wrong
  way and sometimes slides in from the wrong side. It couldn't be reproduced
  in Chromium's touch emulation at 875×971: frame captures showed the panel
  entering and leaving on the right. One lead: `RightSidebar` sets a width and
  a width transition on the temporary drawer's root as well as its paper.

## Dependencies

- **Dependabot alerts left open on purpose (2026-12-02, v2.38.3).** None
  reaches the running app; dismiss them on GitHub as "vulnerable code not
  used", and look again when the packages that pull them in release new
  versions:
  - `tar` 7 (about 20 alerts, backend and frontend): through `node-gyp` 13,
    through `fsevents`, a macOS-only optional package never installed on
    Linux or in the images. node-gyp's newest release still asks for tar 7;
    forcing tar 8 with a resolution could break native builds.
  - `glob` 11 (frontend): through `workbox-build` 7.4, at build time only;
    the fix is glob 13, outside workbox's range.
  - `minimatch` 10: through `nodemon` (backend, its newest release still
    asks for 10) and `@typescript-eslint/typescript-estree` (frontend,
    pinned by `@eslint-react`); lint and the dev server only.
  - `@mui/x-license-pro` (frontend): kept on purpose, see AGENTS.md
    ("Staying on these versions" under DataGrid).

## Tests

- **The login tests that sign in with the button race the screen's
  autofill** (`signInWithButton` in `tests/support/passkey.js`). It waits for
  the second `/api/login/passkey/options` request (the autofill's), then adds
  the saved passkey; if the browser's autofill `credentials.get` hasn't
  started yet, Chrome's virtual authenticator answers it at once and the
  screen signs in by itself (verify 12 ms after the passkey was added, no
  click), so the click on "Sign in with passkey" or "Continue" finds its
  button gone and the test times out. The tests after it then fail too. In a
  cloud container (2026-12-09) it failed in most runs on
  `feature/getting-started-tour` and passed on `dev`, whose pages load a
  little sooner; the app is right (choosing the passkey in autofill signs in).
  Fix: add the passkey before the autofill starts and keep the autofill from
  answering (e.g. `WebAuthn.setAutomaticPresenceSimulation` off until the
  click), or check the button's sign-in without an autofill running.
- **"an MCP client connects through the consent page and is revoked in
  Settings" fails in a cloud container** (`interactions.spec.js`, 2026-12-09,
  on `dev` and on `feature/getting-started-tour` alike, every run). The test
  closes its callback server as soon as the page reaches it, and the
  container's Chromium (an older build than the tests' Playwright) then asks
  that server for `/favicon.ico`, whose refused connection is a
  `console.error` that `support/test.js` fails on. Fix: close the server
  after the test, or allow that one message in the test's `allowedProblems`.
- **A frontend unit test depends on the machine's time zone.**
  `activityDateTime.test.js` "a changed time is saved in the device's zone
  with that date's offset" expects `-05:00` (Toronto) and fails on a UTC
  machine (a cloud container, 2026-11-27). Fix: set `TZ` for Vitest
  (`process.env.TZ` in its config, or `TZ=America/Toronto` in the script).
- **"dragging the fill handle fills several columns down" sometimes stops a
  row short** (bulk edit, `interactions.spec.js`). In a cloud container
  (2026-12-02) it failed in 2 of 6 runs of the `interactions` project: the
  drag filled two of the three rows below (two PATCHes, not three), with the
  pointer over the third. It passed in the other runs, with and without the
  tests before it, so it looks like a timing problem of `dragFill`'s mouse
  moves rather than of the app. Not yet reproduced on a desktop.
- **The seeded accounts have no starting balance.** `tests/fixtures/seed.sql`
  inserts accounts without a `startTransactionID`, so Settings > Accounts
  shows a blank Starting Balance for each (not an app bug). Setting one would
  change the snapshots.
- **"double-tapping a net worth legend item solos its series" failed once.**
  It found no hidden legend items on one `TEST_QUICK` run (2026-11-07) and
  passed on the rerun. Watch for it under load.
- **The inner-screen Portfolio screenshot failed once under load.** On a
  4-worker full run (2026-11-25) `screens-inner` "portfolio" logged MUI's
  "The parent DOM element of the Data Grid has an empty width" error, which
  stopped `interactions`; it passed four times alone and in the next full
  run. A grid on the page is measured for a moment while its box has no
  width; the cause isn't found yet. Watch for it under load.
