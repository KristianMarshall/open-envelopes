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
- **Behind a second proxy (SWAG on prod) the backend probably sees neither
  HTTPS nor the client's IP.** (From reading the code, to confirm on the dev
  site.) `eb-frontend/nginx.conf` sets `X-Forwarded-Proto $scheme`, which is
  `http` when SWAG forwards to nginx, so `secure: "auto"` never marks the
  session cookie Secure. With `trust proxy` at 1, `req.ip` is SWAG's address,
  so the per-IP rate limits (sign-in: 100 per 15 minutes) are shared by every
  client. The nginx half is fixed (it keeps an incoming
  `X-Forwarded-Proto`, 2026-11-27); `TRUST_PROXY_HOPS=2` was set in prod's
  Portainer stack on 2026-11-30; still to confirm that SWAG sends
  `X-Forwarded-For` (sign-in still works, and `req.ip` is the visitor's).

## Display and accessibility

- **The balances panel sometimes slides the wrong way on the Fold's inner
  screen.** On a real Galaxy Z Fold 7 inner display (875px wide, where the
  accounts and envelopes panel is a drawer), it mostly slides out the wrong
  way and sometimes slides in from the wrong side. It couldn't be reproduced
  in Chromium's touch emulation at 875×971: frame captures showed the panel
  entering and leaving on the right. One lead: `RightSidebar` sets a width and
  a width transition on the temporary drawer's root as well as its paper.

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
- **"update checks are turned off and on in Settings > Display" failed once**
  (cloud container, `@settings` run, 2026-11-30: "Clicking the checkbox did
  not change its state"). Likely an app race, from reading the code:
  `SettingSwitch` in `UpdatesSection.jsx` shows the value being saved
  (`pending`) until its save's revalidation ends, then clears it; a second
  toggle started before that ends has its `pending` cleared by the first one's
  `finally`, so the switch shows the old saved value until its own save
  revalidates. Only a quick double toggle shows it (a flicker; what is saved is
  right). Fix: clear `pending` only if it is still that change's value.
- **"double-tapping a net worth legend item solos its series" failed once.**
  It found no hidden legend items on one `TEST_QUICK` run (2026-11-07) and
  passed on the rerun. Watch for it under load.
- **The inner-screen Portfolio screenshot failed once under load.** On a
  4-worker full run (2026-11-25) `screens-inner` "portfolio" logged MUI's
  "The parent DOM element of the Data Grid has an empty width" error, which
  stopped `interactions`; it passed four times alone and in the next full
  run. A grid on the page is measured for a moment while its box has no
  width; the cause isn't found yet. Watch for it under load.
