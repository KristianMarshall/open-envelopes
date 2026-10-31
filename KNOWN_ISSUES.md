# Known Issues

Bugs found while building the end-to-end tests (October 2026). None were caused
by the dependency upgrades. Where a test covers a bug, fixing it makes that
test start passing; remove its `test.fail()` or `allowedProblems` entry then.

## Functional

- **An expired session doesn't sign the user out.** Only logging out opens
  the login dialog and closes the event stream. When the session expires
  (cookies last a week), API calls fail with 401 errors, the stream stays
  open, and no sign-in prompt appears until a reload.

## Display and accessibility

Captured as-is in the baseline screenshots.

- **Signed-out pages show an error behind the sign-in dialog.** The page
  loaders get 401s, so the error page ("Oops! ... 401: Unauthorized") renders
  under the dialog until signing in revalidates (see the sign-in screenshot).
- **Net Worth chart:** y-axis labels are truncated (`$60…`), the x-axis has no
  month labels, and the Net line isn't visible.

## Stale files

- `eb-backend/db/createTestData.sql` no longer matches the schema (e.g.
  `category` has an extra column). The tests use `tests/fixtures/seed.sql`.
