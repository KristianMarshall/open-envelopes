# Known Issues

Bugs found while building the end-to-end tests (October 2026). None were caused
by the dependency upgrades. Where a test covers a bug, fixing it makes that
test start passing; remove its `test.fail()` or `allowedProblems` entry then.

## Functional

- **An expired session doesn't sign the user out.** Only logging out opens
  the login dialog and closes the event stream. When the session expires
  (cookies last a week), API calls fail with 401 errors, the stream stays
  open, and no sign-in prompt appears until a reload.

- **Migration bookkeeping isn't awaited.** In `eb-backend/db/db.js`,
  `setupDatabase` and `runMigrations` call `updateSchemaVersion` and
  `updateMigrationTable` without `await`, so a process that exits right after
  startup can skip recording the schema version or migration.
- **Some inputs aren't validated.** The net worth `DELETE` routes accept
  `id: null` (`isNaN(null)` is false), and Account settings PATCHes the whole
  row, including fields like `endTransactionID`, without validation.
- **The Dashboard's "Category Budget" column is always blank.** The
  `Dashboard` SQL view has no budget column, so every row shows nothing and
  editing the cell would save `undefined`.
- **The account menu's "Settings" item only closes the menu.**
- **Account Reports' account filter can't detect "all accounts".** Its change
  handler compares `e.target.value === accounts.length`, but the value is an
  array, so the comparison is always false.
- **An edit can sometimes not be undone (Transactions, Premium).** Now and
  then the Undo and Redo buttons both go disabled straight after an edit, so
  that edit can't be undone. The e2e test "undoing and redoing a transaction
  memo edit restores the row" fails on its last Undo about one run in three
  or four when other test runs load the machine. The likely cause is MUI's
  history validation: it compares each recorded step with the grid's current
  row on every rows/columns/pagination event, and clears the whole stack if
  they differ, which can happen while the edit is still being saved.
- **Moving an envelope to another group doesn't show until a refresh.** In
  Settings > Budget Config, choosing a new Category Group saves, but the row
  stays under its old group until the page is reloaded.
- **Debug logging left in.** `tableInsert` in `db/db.js` logs every insert
  result, and `sendEvent` in `Events.route.js` logs once per client per event.

## Display and accessibility

Captured as-is in the baseline screenshots.

- **Signed-out pages show an error behind the sign-in dialog.** The page
  loaders get 401s, so the error page ("Oops! ... 401: Unauthorized") renders
  under the dialog until signing in revalidates (see the sign-in screenshot).
- **Net Worth chart on a phone:** the legend takes most of the chart's width
  (mobile audit item 17; the responsive layout check fails at 360-480px).
- **The balances panel sometimes slides the wrong way on the Fold's inner
  screen.** On a real Galaxy Z Fold 7 inner display (875px wide, where the
  accounts and envelopes panel is a drawer), it mostly slides out the wrong
  way and sometimes slides in from the wrong side. It couldn't be reproduced
  in Chromium's touch emulation at 875×971: frame captures showed the panel
  entering and leaving on the right. One lead: `RightSidebar` sets a width and
  a width transition on the temporary drawer's root as well as its paper.
- **The account list's collapse button has no accessible name.**
- **Account Reports' filter dropdowns use the wrong outline label.** Their
  `OutlinedInput` is labelled "Tag" while the field label is "Filter ...", so
  the gap in the outline may not fit the label.
- **Date edit cells use a different format from the date column.** Editing
  shows `20/12/2022`; the column shows `Tue, Dec 20, 2022`.
- **Accounts settings show a blank "Starting Balance" for every seeded
  account.** Possibly just the test data; check against a real database.
