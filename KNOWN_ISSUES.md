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

- **Grids scroll a few pixels sideways inside themselves on narrow
  screens.** On the cover screen and at 360px the Vendors grid's scroller is
  3 to 5px wider than its box (`scrollWidth - clientWidth`), with the old
  stretching column too; the page itself doesn't scroll. Measured with a
  check in `responsive-layout.spec.js` that was taken out again. Seen
  2026-11-27. Cause (traced the same day): MUI draws the last column's
  separator 5px past its edge (`columnSeparatorOffset = -5` in its
  `GridRootStyles`), which a classic scrollbar's room hides on the desktop but
  nothing covers on a phone's overlay scrollbar. `overflow: hidden` on
  `.MuiDataGrid-columnHeader--last` in `StripedDataGrid` (what MUI does once a
  grid scrolls sideways) fixed it in a trial; on the local branch
  `backup/vendors-clip`.
- **An undo of a delete puts the row second to last, not last, in an open
  grid when its entry's index is -1** (the assistant's `stepFromChange`, the
  Dashboard's "Move money here"): MUI's `setRowIndex` does
  `splice(-1, 0, row)`. The getting-started steps use `AT_END`
  (`undoResources.js`) instead. Found 2026-11-27.
- **`Routes/Categories.route.js` mounts its router on itself**
  (`router.use("/category", router)`), so its routes also answer without the
  prefix (`/api/group`, `/api/starter`, ...). Harmless so far. Found
  2026-11-27.
- **Transactions added by another session appear on the last page.** The
  Transactions grid's only sort is the hidden `newRow` column, so rows added by
  `useSSEvents` (and undo of a delete is fine, it restores the index) are
  appended to the end of the rows and land on the last page until a reload.
  Envelope Transfer fixed this with a `sortComparator` on its `newRow` column
  (date, then ID, newest first); Transactions needs the same.
- **Budget Config's toolbar "Add Envelope" uses a fixed group.** It calls
  `addCategory(2)` in `Pages/Settings/BudgetSettings.jsx`, so the new
  envelope goes to group 2 whether or not it exists (the test seed has groups
  3 to 5, so saving it would fail on the foreign key). The group heading's own
  "Envelope" button works. Fix: ask for the group, as the Dashboard's phone
  dialog does, or add to the first group.
- **Deleting a group leaves its deleted envelopes with no group.**
  `deleteCategoryGroup` sets `catGroupID = NULL` on the envelopes in it that
  were only marked deleted. Since every envelope now needs a group (an
  envelope without one broke the envelope pickers on prod, 2026-11-25), undoing
  the delete of such an envelope is refused with a 400. Fix: move them to
  group 2 instead, or bring the group back on undo.
- **Dashboard group headings are named by position.** `Pages/Dashboard/index.js`
  names a heading `categoryGroups[catGroupID - 1]`, which is the right group
  only while the group IDs have no gaps; after a group is deleted the
  headings below it show the wrong names, and the grid's group column
  (`Dashboard.jsx`, `categoryGroups[value - 1].catGroupName`, no `?.`) can
  throw. Fix: look the name up with `categoryGroupMap`.
- **Budget Config shows other sessions' new envelopes at the end.** Since the
  grid keeps its own rows (for undo), an envelope another session adds or
  restores is appended at the bottom instead of under its group, and another
  session's group rename shows after a reload.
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

- **The phone edit dialog stays open when another session deletes its row.**
  Saving it then fails with the API's 400 (an update of a missing ID is
  refused since the request validation change), shown as an error in the
  dialog. The dialog should close, or say the transaction was deleted, when
  an SSE delete removes its row. (Found by the list view agent, 2026-11-10.)

- **The Portfolio's activity list may include deleted accounts' rows.** (From
  reading the code, not reproduced.) `snapshot()` reads every account's
  activities, so with "All accounts" the Activity tab can show a soft-deleted
  account's rows. The assistant's `list_portfolio_activity` leaves them out.
- **The assistant reports a duplicate name as "The change failed."** (From
  reading the code, not reproduced.) `aiSdkTools.js` passes on only an
  `ApiError`'s message, while the API's `errorHandler` also turns duplicate-key
  and foreign-key errors into a plain message. It affects every write tool, for
  example renaming an investment account to a name in use.
- **Security search takes one word.** `search` refuses a query with a space, so
  "S&P 500" finds nothing, on the page and through the assistant.
- **Behind a second proxy (SWAG on prod) the backend probably sees neither
  HTTPS nor the client's IP.** (From reading the code, to confirm on the dev
  site.) `eb-frontend/nginx.conf` sets `X-Forwarded-Proto $scheme`, which is
  `http` when SWAG forwards to nginx, so `secure: "auto"` never marks the
  session cookie Secure. With `trust proxy` at 1, `req.ip` is SWAG's address,
  so the per-IP rate limits (sign-in: 100 per 15 minutes) are shared by every
  client. The nginx half is fixed (it keeps an incoming
  `X-Forwarded-Proto`, 2026-11-27); prod still needs `TRUST_PROXY_HOPS=2` in
  its Portainer stack, once confirmed that SWAG sends `X-Forwarded-For`.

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

- **A frontend unit test depends on the machine's time zone.**
  `activityDateTime.test.js` "a changed time is saved in the device's zone
  with that date's offset" expects `-05:00` (Toronto) and fails on a UTC
  machine (a cloud container, 2026-11-27). Fix: set `TZ` for Vitest
  (`process.env.TZ` in its config, or `TZ=America/Toronto` in the script).
- **"is deleted with its balance moved, and undo and redo move it back and
  forth" checks too early** (Budget Config undo, `interactions.spec.js`).
  Its second Undo waits only for the POST that restores the envelope, then
  reads the transfers, but the step deletes the moved balance's transfer
  with a second request after that POST (`deleteMoved` in
  `Undo/resources/category.js`), so the transfer can still be there. It
  failed twice in a row in a cloud container (2026-11-27); the first Undo in
  the same test waits for the "Undid" alert and passes. Fix: wait for the
  alert (or the DELETE of `envelope-transfer`) before reading.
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
