# Known Issues

Bugs found while building and running the end-to-end tests. Where a test
covers a bug, fixing it makes that test start passing; remove its
`test.fail()` or `allowedProblems` entry then.

## Needs a decision

Nothing open.

Decided (2026-11-07): deleting an account with a balance takes it out of
Available to Budget, after the "Account Has Balance" dialog warns about it
(move or unbudget the money first); accounts aren't meant to carry debt, so a
negative starting balance stays blocked (debts belong on Net Worth), except
one that a CSV import worked out (2026-12-22); the date
edit cell's plain format is intended.

## Functional

- **Settings > Display: a second colour choice right after the first can jump
  back for a moment.** Each save reads the user's row again (`saveThemeChoices`
  in `MainLayout.jsx`, since the tour); when the first save's answer arrives
  after the second choice, the app shows the first colours until the second
  save's answer comes. Nothing wrong is saved. The e2e test "picking a colour
  tints the panels for a user who never chose, not for one who chose neutral"
  fails on it now and then (1 of 12 runs, 2026-12-22): it picks "Tinted" while
  the panels are still shown as tinted, so nothing is saved. Read from the
  code and the failed run's screenshot, not yet proven by a fix.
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
  Transactions does it in about 1 of 20 tries (2026-12-25) when another session
  deletes a pending row within milliseconds of the pending line being folded;
  React renders again and the table is right.
- **Budget Config: a group another session restores shows at the end.** An
  undo in another tab brings a deleted group back under its old ID, and this
  tab's grid appends its heading after the last group until a reload (envelopes
  moved under their group's heading since 2026-11-30, headings aren't).
- **Budget Config: an envelope restored into "No Group" shows in its old
  place.** Undoing an envelope's delete after another tab deleted its group
  puts it in "No Group", but this tab's grid shows it where it was until a
  reload.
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

## Display and accessibility

- **The top bar cuts off the end of the version on a 360px wide phone.** Since
  the version has two digits at the end (2.57.10), "Budget" and the version
  need 106px and have 100px beside the icon that only the development build
  shows. The e2e test "the app title fits the top bar" fails on it in
  `layout-phone-360` (2026-12-27; it passes with 2.57.9). Not checked in a
  production build, which has no such icon.

- **The balances panel sometimes slides the wrong way on the Fold's inner
  screen.** On a real Galaxy Z Fold 7 inner display (875px wide, where the
  accounts and envelopes panel is a drawer), it mostly slides out the wrong
  way and sometimes slides in from the wrong side. It couldn't be reproduced
  in Chromium's touch emulation at 875×971: frame captures showed the panel
  entering and leaving on the right. One lead: `RightSidebar` sets a width and
  a width transition on the temporary drawer's root as well as its paper.

## Dependencies

- **Dependabot alerts left on purpose (2026-12-23, v2.49.6; first list
  2026-12-02).** None reaches the running app; dismiss them on GitHub, and
  look again when the packages that pull them in release new versions:
  - `koa` 3 (backend, no fixed version yet): through `oidc-provider`, the MCP
    server's sign-in, so only with `MCP_ENABLED`. The alert is about apps
    that allow or refuse by `ctx.hostname`; neither the app nor
    `oidc-provider` does. Update it once a fix is out.
  - `plist` 3 (store app): through `xcode`, when Expo generates the iPhone
    project. The alert is in the binary parser, which 3.x doesn't have; the
    fix is plist 5, outside `simple-plist`'s range.
  - `minimatch` 10: through `nodemon` (backend, its newest release still
    asks for 10), `@typescript-eslint/typescript-estree` (frontend, pinned
    by `@eslint-react`) and `@expo/fingerprint` (store app); lint, the dev
    server and Expo's build tools only.
  - `glob` 11 (frontend): through `workbox-build` 7.4, at build time only;
    the fix is glob 13, outside workbox's range.

## Tests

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
- **"more pending ones than fit have pages" logged a missing row once.**
  MUI's actions cell (`GridActionsCell`) threw "No row with id #50 found"
  while React was drawing the grid at the moment a row left it (2026-12-22,
  a run with four browsers at once); React drew it again and the page was
  right. It passed alone. Watch for it under load.
