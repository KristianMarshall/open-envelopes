# Known Issues

Bugs found while building and running the end-to-end tests. Where a test
covers a bug, fixing it makes that test start passing; remove its
`test.fail()` or `allowedProblems` entry then.

## Needs a decision

- **A deleted account keeps its name.** Account names are unique, and
  deleting an account that has transactions only ends it, so its name stays
  taken: "Old Credit Card" can't be added again after deleting it, though the
  grid no longer lists it. Adding or renaming to a taken name now gets a clear
  400 ("An account named ... already exists (a deleted account keeps its
  name)"). Options: free the name when the account is ended (e.g. rename the
  ended row to "... (deleted)", which undo must restore), let adding that name
  bring the old account back, or keep the rule.

Decided (2026-11-07): deleting an account with a balance takes it out of
Available to Budget, after the "Account Has Balance" dialog warns about it
(move or unbudget the money first); accounts aren't meant to carry debt, so a
negative starting balance stays blocked (debts belong on Net Worth); the date
edit cell's plain format is intended.

## Functional

- **Transactions added by another session appear on the last page.** The
  Transactions grid's only sort is the hidden `newRow` column, so rows added by
  `useSSEvents` (and undo of a delete is fine, it restores the index) are
  appended to the end of the rows and land on the last page until a reload.
  Envelope Transfer fixed this with a `sortComparator` on its `newRow` column
  (date, then ID, newest first); Transactions needs the same.
- **No delete confirmation for an account whose balance is only its starting
  balance.** The dialog shows when `pendingBalance != 0` and
  `startingBalance != pendingBalance`, so an account that only has its
  starting balance is deleted without the "Account Has Balance" warning,
  although that balance also leaves Available to Budget.
- **The Dashboard's "Category Budget" column is always blank.** The
  `Dashboard` SQL view has no budget column. Editing the cell does set the
  envelope's budget; the cell should show the current one.
- **Moving an envelope to another group doesn't show until a refresh.** In
  Settings > Budget Config, choosing a new Category Group saves, but the row
  stays under its old group until the page is reloaded.
- **Account changes aren't atomic.** Changing an account's name and starting
  balance together updates the start transaction first, so a name conflict
  then fails the PATCH with the balance already changed. `createAccount`
  (its `//TODO surround with transaction`) has the same gap.
- **POST /account isn't validated.** `createAccount` inserts the whole body,
  so fields like `endTransactionID` can be set. PATCH /account now only takes
  the name, hidden, net worth and starting balance.
- **Events are sent before a database transaction commits.** `tableInsert`,
  `tableUpdate` and `tableDelete` send their event straight away, also when
  given a `transactionWrapper` connection (as `deleteAccount` does), so other
  sessions see changes that are rolled back if a later step fails.
- **Deleting an envelope with "move balance" isn't atomic.** `deleteCategory`
  in `db/queries/Category.queries.js` creates the balance transfer before the
  delete, outside a `transactionWrapper`, so a failed delete leaves the
  transfer.
- **Tabs in one browser don't update each other.** `sendEvent` skips every
  event stream of the session that made a change (to avoid echoing a change
  back to the tab that made it), and tabs in one browser share a session
  cookie. So an edit in one tab doesn't show in another tab of the same
  browser until it reloads; other browsers and devices update. To test live
  updates locally, use a private window or a second browser. A fix: give each
  tab an ID, send it with API calls and the event stream, and skip by that.
- **An open event stream doesn't notice an expired session.** A tab left open
  keeps its stream after the session expires; the app signs out on the next
  401 (an API call, or the stream reconnecting).
- **A loader racing a sign-in can reopen the sign-in dialog.** A loader that
  started before signing in and gets its 401 after it calls the signed-out
  handler again. Narrow; not seen in practice.
- **Pages of 0 or less are accepted.** `getTransactions` and the category
  transfer query check `isNaN(page)` only.
- **Small backend oddities.** `Routes/Categories.route.js` mounts the router
  on itself (`router.use("/category", router)`), and `updateMigrationTable`
  puts the migration file name into the SQL string instead of a placeholder
  (only local file names reach it).

## Display and accessibility

- **The balances panel sometimes slides the wrong way on the Fold's inner
  screen.** On a real Galaxy Z Fold 7 inner display (875px wide, where the
  accounts and envelopes panel is a drawer), it mostly slides out the wrong
  way and sometimes slides in from the wrong side. It couldn't be reproduced
  in Chromium's touch emulation at 875×971: frame captures showed the panel
  entering and leaving on the right. One lead: `RightSidebar` sets a width and
  a width transition on the temporary drawer's root as well as its paper.
- **A long sign-in error widens the sign-in box.** The error `Alert` in
  `Pages/Login/Login.jsx` grows the box to fit the message on one line instead
  of wrapping it. The box (`style` at the top of the file) is absolutely
  positioned and only has a `minWidth: 300`, so it sizes to its content. Give
  it a fixed width that still fits a phone (e.g. `width: "min(400px, calc(100vw
  - 32px))"`), so the alert wraps.

## Tests

- **The seeded accounts have no starting balance.** `tests/fixtures/seed.sql`
  inserts accounts without a `startTransactionID`, so Settings > Accounts
  shows a blank Starting Balance for each (not an app bug). Setting one would
  change the snapshots.
- **"double-tapping a net worth legend item solos its series" failed once.**
  It found no hidden legend items on one `TEST_QUICK` run (2026-11-07) and
  passed on the rerun. Watch for it under load.
