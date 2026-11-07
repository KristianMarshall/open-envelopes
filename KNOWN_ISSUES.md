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
- **What deleting an account with transactions means.** The transactions
  stay, and an "Account deleted" transaction in Available to Budget takes out
  the full pending balance (pending transactions included). Reports differ:
  Net Worth keeps a closed account's history up to its close, while
  `AccountBalanceReport` leaves it out. Alternatives: ask whether to move the
  balance first, refuse while there is a balance, or delete the transactions
  too.
- **The account delete dialog only shows sometimes.** It appears only when
  `pendingBalance != 0` and `startingBalance != pendingBalance`, so a
  zero-balance account with history, or one whose only transaction is its
  starting balance, is deleted without a confirmation. Its text says to move
  the balance before deleting, but the dialog offers no way to do that.
- **A negative starting balance can't be entered.** The Starting Balance
  validation in `AccountSettings.jsx` rejects `value <= 0`, but debts are
  entered as negative amounts everywhere else (the seed's Old Credit Card
  opens at -150). Probably a bug; allowing it changes data entry.
- **The Dashboard's "Category Budget" column is always blank.** The
  `Dashboard` SQL view has no budget column, so every row shows nothing and
  editing the cell would save `undefined`. Remove the column or add a budget
  to the view.
- **Date edit cells use a different format from the date column.** Editing
  shows `20/12/2022`; the column shows `Tue, Dec 20, 2022`.

## Functional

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
  transfer. It also dates it with `new Date().toISOString()` (UTC) instead of
  Luxon like the rest of the backend.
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

## Tests

- **The seeded accounts have no starting balance.** `tests/fixtures/seed.sql`
  inserts accounts without a `startTransactionID`, so Settings > Accounts
  shows a blank Starting Balance for each (not an app bug). Setting one would
  change the snapshots.
- **"double-tapping a net worth legend item solos its series" failed once.**
  It found no hidden legend items on one `TEST_QUICK` run (2026-11-07) and
  passed on the rerun. Watch for it under load.
