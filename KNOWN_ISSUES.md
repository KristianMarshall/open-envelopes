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
- **Debug logging left in.** `tableInsert` in `db/db.js` logs every insert
  result, and `sendEvent` in `Events.route.js` logs once per client per event.

## Display and accessibility

Captured as-is in the baseline screenshots.

- **Signed-out pages show an error behind the sign-in dialog.** The page
  loaders get 401s, so the error page ("Oops! ... 401: Unauthorized") renders
  under the dialog until signing in revalidates (see the sign-in screenshot).
- **Net Worth chart on a phone:** the legend takes most of the chart's width.
