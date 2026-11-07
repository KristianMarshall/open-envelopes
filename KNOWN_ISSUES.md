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
- **Account Reports' "Filter Categories" is blank when nothing is excluded.**
  Its `renderValue` returns "All Categories" for an empty selection, but a
  multiple `Select` only calls `renderValue` for an empty value with
  `displayEmpty`, so the field shows nothing. Adding `displayEmpty` changes the
  label layout and the account-reports baselines.
- **Moving an envelope to another group doesn't show until a refresh.** In
  Settings > Budget Config, choosing a new Category Group saves, but the row
  stays under its old group until the page is reloaded.
- **Rows deleted in another session stay in an open grid until a reload.**
  `useSSEvents` applies insert and update events but ignores deletes. The
  Transactions, Envelope Transfer and Net Worth grids keep their own rows
  (so a late loader refresh can't undo an undo), so nothing else removes the
  row. Handling `delete` events in `useSSEvents` would fix all three. The
  Accounts and Vendors settings grids have the same problem, plus one more
  case: deleting an account or vendor that transactions use only marks it
  deleted, so other sessions get an update event (`endTransactionID` or
  `vendorDeleted`), not a delete, and keep showing the row until a reload.
- **Deleting an account sends its event back to the session that deleted it.**
  When the only transaction is the start transaction, `deleteAccount` in
  `db/queries/Account.queries.js` removes it and calls itself again without
  `triggeringSessionID`, so the final delete event isn't skipped for the
  deleting session.
- **Some accounts silently can't be deleted.** If an account has exactly one
  transaction and it isn't the start transaction, `deleteAccount` matches
  neither branch: nothing is deleted or ended, but the route still answers
  200. The Accounts grid then removes the row (and records an undo step whose
  undo is refused, since the account still exists) until a reload. An
  account added without a starting balance and given one transaction hits
  this.
- **Debug logging left in.** `tableInsert` in `db/db.js` logs every insert
  result, and `sendEvent` in `Events.route.js` logs once per client per event.

## Display and accessibility

- **The top bar logo mixes `margin` and `marginBottom`.** In
  `Components/Topbar/Topbar.jsx` the logo's `margin` follows the small-screen
  media query while `marginBottom` stays fixed. When `margin` changes on a
  re-render, React logs "Updating a style property during rerender (margin)
  when a conflicting property is set (marginBottom)" with `console.error`, so
  an e2e test fails whenever that happens (seen once on Account Reports with
  4 workers, 2026-11-07).

Captured as-is in the baseline screenshots.

- **Signed-out pages show an error behind the sign-in dialog.** The page
  loaders get 401s, so the error page ("Oops! ... 401: Unauthorized") renders
  under the dialog until signing in revalidates (see the sign-in screenshot).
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
