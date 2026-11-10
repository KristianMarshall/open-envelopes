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

- **Transactions added by another session appear on the last page.** The
  Transactions grid's only sort is the hidden `newRow` column, so rows added by
  `useSSEvents` (and undo of a delete is fine, it restores the index) are
  appended to the end of the rows and land on the last page until a reload.
  Envelope Transfer fixed this with a `sortComparator` on its `newRow` column
  (date, then ID, newest first); Transactions needs the same.
- **The Dashboard's "Category Budget" column is always blank.** The
  `Dashboard` SQL view has no budget column. Editing the cell does set the
  envelope's budget; the cell should show the current one.
- **Moving an envelope to another group doesn't show until a refresh.** In
  Settings > Budget Config, choosing a new Category Group saves, but the row
  stays under its old group until the page is reloaded.
- **Deleting an envelope with "move balance" isn't atomic.** `deleteCategory`
  in `db/queries/Category.queries.js` creates the balance transfer before the
  delete, outside a `transactionWrapper`, so a failed delete leaves the
  transfer.
- **An open event stream doesn't notice an expired session.** A tab left open
  keeps its stream after the session expires; the app signs out on the next
  401 (an API call, or the stream reconnecting).
- **A loader racing a sign-in can reopen the sign-in dialog.** A loader that
  started before signing in and gets its 401 after it calls the signed-out
  handler again. Narrow; not seen in practice.
- **Other dates come from the server's clock, which is UTC.** Got Paid now takes
  the user's local date from the browser, but `DateTime.now()` on the backend
  still dates the transfer made when an envelope is deleted with its balance
  moved (`Category.queries.js`), the transaction made when an account is deleted
  or its starting balance set (`Account.queries.js`), and is the default end
  date of the dashboard and reports (`Dashboard.queries.js`,
  `Reports.queries.js`). After about 7 pm Eastern these are dated tomorrow, and
  on a month's last evening they land in the next month. Fix like Got Paid: send
  the browser's date.
- **Envelopes with a frequency from before Budget Config showed one.** Budget
  Config had no Frequency column until the Got Paid rework, but every envelope
  has a `timeOpID`. An envelope whose `timeOpID` isn't monthly (or empty) now has
  its budget read as that period's amount. Check Budget Config's Frequency
  column after upgrading.
- **Pages of 0 or less are accepted.** `getTransactions` and the category
  transfer query check `isNaN(page)` only.
- **Small backend oddities.** `Routes/Categories.route.js` mounts the router
  on itself (`router.use("/category", router)`), and `updateMigrationTable`
  puts the migration file name into the SQL string instead of a placeholder
  (only local file names reach it).

- **Saving a row that another session deleted shows it again.** A `PATCH` for
  a transaction ID that no longer exists answers 200 instead of 404/400, so if
  another session deletes a row while it is open in the phone edit dialog (or
  in row edit mode), saving reports success and the row reappears in the
  grid, though the server has nothing to update. The list view dialog makes
  this easier to hit. The `PATCH` routes should
  check `affectedRows` and answer 400 "not found", and the dialog should close
  when an SSE delete removes its row. (Found by the list view agent,
  2026-11-10.)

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
