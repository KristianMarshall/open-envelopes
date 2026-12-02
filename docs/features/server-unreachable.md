# When the server can't be reached

**Status: shipped (v2.39.0).** How it works now is in AGENTS.md ("When the server can't be reached"); "As built" at the end says where it differs from this plan.

## The problem

When the app can't reach its backend, it shows what the browser says ("Failed
to fetch") or a bare status ("502: "), and nothing says what to check. The
budget's backup copies on this device can't be reached either, which is the
moment they matter most.

What happens today, from the code:

- **On opening the app.** The service worker serves the app from its cache,
  so the page loads. The main layout loader's `GET /api/user` then fails.
  `Layout/index.js` keeps any error as `userError`, so `MainLayout` opens the
  sign-in dialog, as if the person were signed out. The dialog's
  `register/open` check fails and counts as "closed", and the automatic
  passkey try fails with "Failed to fetch". Behind the dialog, the sidebar
  loader fails and its `Error` page says "Oops! Sorry, an unexpected error has
  occurred. Failed to fetch".
- **During use.** A save fails, and the page's snackbar shows the error's
  message ("Failed to fetch", or "502: " behind nginx or SWAG, whose answer is
  HTML, not JSON). A page that opens shows the same `Error` page.
- **The event stream.** When the server is off entirely, `EventSource`
  retries by itself. But when a proxy answers instead (nginx's or SWAG's 502
  while the backend restarts), the browser closes the stream for good: the
  standard says a non-200 answer ends it. `onerror` then asks `/api/user`,
  and when that fails it does nothing. So after a backend restart on prod, a
  page open in the browser gets no more live updates until it is reloaded,
  and the snackbar about a new version, which waits for the stream to
  reconnect, doesn't show. Found in the code; the e2e test in phase 3 shows
  it.
- **Device copies.** They are listed only in Settings > Backups, which needs
  the server.

Which failures count as "can't reach the server":

| What happened | What the browser sees | Today |
| --- | --- | --- |
| Server off, Docker stopped, no network | `fetch` throws a `TypeError` | "Failed to fetch" |
| Backend down behind nginx or SWAG | 502 or 504, HTML body | "502: " |
| A proxy with no upstream at all | 503, HTML body | "503: " |
| A restore is under way (`restoreGate`) | 503, JSON `{ error }` | Its own message (kept as is) |

The rule: `fetch` threw, or the status is 502, 503 or 504 and the body isn't
the backend's JSON (no `error` string). The backend's own 503s keep their
message.

## Phase 1: one message for "can't reach the server" (about 1.5 hours)

- `src/utils/unreachable.js` (pure, unit-tested):
  - `isUnreachableAnswer(status, json)`: the rule above.
  - `unreachableText(online)`: one line for snackbars and alerts.
    - Offline: "This device is offline. Changes can't be saved until it's
      back online."
    - Otherwise: "Can't reach the budget's server. Check that it's running
      (and Docker, if it runs in Docker) and that this device is online."
- `fetchWrapper` (`utils/api.js`):
  - When `fetch` throws or the answer matches the rule, it throws
    `ApiError(0, unreachableText(navigator.onLine), "unreachable")`.
  - It no longer logs "JSON parse failed" for a body that isn't JSON (the HTML
    of a 502).
  - An `isUnreachable(error)` helper checks for `errorCode === "unreachable"`.
- Every snackbar and alert that shows `error.message` then reads the new text
  with no change of its own: grid saves, dialogs, Got Paid, the sign-in
  form's passkey errors.
- Requests that don't go through `fetchWrapper` use the same text:
  - `deviceCopies.js`'s `download`;
  - the assistant's chat stream, whose error the panel shows;
  - the restore dialog's upload.

  Each is a catch that uses `unreachableText` when `fetch` threw.

## Phase 2: the "can't reach the server" screen, with this device's copies (about 2.5 hours)

**`Components/ServerUnreachable/ServerUnreachable.jsx`**, shown in place of a
page:

- **Heading:** "Can't reach the server", or "This device is offline". The
  heading follows the browser's `online` and `offline` events.
- **What to check:** a short list.
  - Is the computer or server the budget runs on turned on?
  - If it runs in Docker (Docker Desktop on a computer), is Docker running?
  - Is this device online? If the budget is opened through Tailscale, is
    Tailscale on, on this device?
  - Updates and restores take the server away for a few minutes; this page
    comes back by itself.
- **Try again:** a button that revalidates the routes.
- **Checking by itself:** every 10 seconds the screen asks `GET /api/health`,
  which is public and makes no session. It also asks at once on the `online`
  event and when the page becomes visible. On `200` it revalidates, so the
  page comes back by itself (question 2).
- **This device's copies:** the copies the device holds (`heldCopies()`),
  newest first, each with its date from its name (`backupTime`) and a **Save
  to a file** button.
  - `saveToFile` moves from `DeviceCopiesSection.jsx` into `deviceCopies.js`,
    so both use it.
  - Copies of more than one budget (after a reinstall) are listed under one
    heading each ("This budget", "Another budget"). Which install is "this"
    comes from `device.json`, which keeps the install ID of the last sync
    (`currentInstallID`, written by `syncCopies`).
  - A line says what a saved copy is for: it's encrypted with the household's
    passphrase, and it can be restored in Settings > Backups or on a new
    install's sign-in screen ("Restore a backup instead").
  - With no copies, the section says the device has none. In a browser
    without the origin private file system, the section isn't shown.
  - No sign-in is needed: the copies are encrypted, and they are already on
    this device for anyone holding it.

**Where it shows:**

- **On opening the app:** the main layout loader throws when `GET /api/user`
  can't reach the server. It no longer keeps that as `userError`, so the
  sign-in dialog doesn't open. The root route's `Error` page then shows the
  screen. That page renders without `MainLayout`, so the screen brings its own
  `ThemeProvider` with this browser's colours (`readChoicesCopy`, as
  `LoadingSpinner` does).
- **A page that fails to load** (`Error.jsx` inside `MainLayout`): the same
  screen, under the top bar.
- **The sign-in dialog:** when its `register/open` check can't reach the
  server, the dialog shows the screen in place of the form. The form's
  automatic passkey try waits for that check, so it doesn't run then.
- **`/login` and `/link`** go through the dialog's code and the new
  messages.

**What the screen can't do:** it needs the app itself, from the service
worker's cache. That works once the app has been opened on the device,
installed or not. A browser that never opened the app, or opened it with
the cache cleared, gets the browser's own error page.

## Phase 3: the event stream comes back, and a notice while it's down (about 1.5 hours)

- **Reconnecting:** when the stream closes for good (`readyState === CLOSED`)
  and `/api/user` can't reach the server, `MainLayout` opens a new stream
  with exponential backoff to a short cap: after 2 seconds, then 4, 8, then
  every 15 seconds until it opens. The cap keeps the wait after the server
  returns at 15 seconds at most; a failed try is one small request, so
  trying that often costs nothing worth counting. The browser's own retries
  (server off entirely, stream not closed) keep their pace. A 401 still opens
  the sign-in dialog, as today.
  - The reconnect runs the stream's `onopen`, so the undo history is cleared
    and the new-version check runs. The update snackbar then shows after a
    restart behind nginx too.
- **The notice** (question 1): while the stream has been down for more than
  15 seconds, a slim warning `Alert` under the top bar (the snackbar's place,
  not hiding Undo and Redo) says "Can't reach the server. Changes won't save
  until it's back." (or the offline text). It goes away when the stream
  reopens. The 15 seconds keep a quick restart from flashing it.

## Tests

- **Unit** (`utils/unreachable.test.js`):
  - The rule for each row of the table.
  - Both texts.
  - `backupTime` and the copies' grouping, if grouping becomes a pure helper.
- **Page tests** (`specs/pages.spec.js`, tag `@layout`, read-only). Each
  test allows its own errors through `allowedProblems`.
  - **Opening the app while the API is down:** `page.route("**/api/**",
    abort)`, plus one test with a 502 HTML answer.
    - The screen shows; the sign-in dialog doesn't.
    - With a fake `.enc` copy written into the origin private file system
      first, the copy is listed and Save to a file downloads it.
    - Then the route is removed, and the screen goes away by itself within
      its check.
  - **A save while the API is down:** the PATCH is aborted, and the snackbar
    shows the new text.
- **The stream** (`specs/interactions.spec.js`): `/api/events` answers 502
  once.
  - The notice shows after 15 seconds; the fake clock moves it on.
  - The stream reopens and the notice goes.
- **Screenshots** (`responsive-screens.spec.js`): the screen at cover and
  desktop width, with one copy listed.
- **By hand (you):**
  - Stop the dev stack's backend and open the installed app on the Fold.
  - Restart it with a page open; the notice shows and goes, and live updates
    come back.

## Effort

About 5.5 hours: phase 1 1.5 h, phase 2 2.5 h, phase 3 1.5 h. Then tests,
docs (AGENTS.md, `features/device-backups.md`, the user guide's "Backups"
and a line on what the screen means) and a full e2e run.

The phases are small and touch the same files (`api.js`, `MainLayout`,
`Error.jsx`), so I'd do them myself, in order, rather than with subagents.

## Decisions (2026-12-02)

The answers to the questions below:

1. Reconnect by itself with the notice, and exponential backoff to a short
   cap: 2, 4, 8, then every 15 seconds.
2. The screen checks every 10 seconds, and when the device comes back
   online.
3. Every copy on the device, grouped by budget.

## Questions as asked

1. **The notice while the stream is down (phase 3).**
   - **(Recommended)** Reconnect by itself and show the notice after 15
     seconds.
   - Reconnect by itself, no notice; failed saves already say it.
   - Leave the stream as it is (it stays down behind a proxy until a
     reload).
2. **The screen checking by itself.**
   - **(Recommended)** Every 10 seconds, and when the device comes back
     online. The page returns by itself after an update or restart.
   - Only the Try again button.
3. **Copies on the screen.**
   - **(Recommended)** Every copy this device holds, grouped by budget.
   - Only the newest copy of the current budget.

## As built (v2.39.0)

- **Reconnecting the stream:** it is tried again after any failure but a 401,
  not only when the server can't be reached: during a restore the backend
  answers 503 itself, and the stream should come back after it.
- **The root error page** (`<Error root />` on the main, `/login` and `/link`
  routes) always brings its own theme now, so other errors on opening the
  app are in the app's colours too.
- **`fetchWrapper` and the backend's own 503** (a restore under way): its
  message now reaches the snackbar; it showed "503: " before.
- **The finding** (EventSource gives up on a proxy's 502) is from the
  standard; the e2e test "the live updates come back after a proxy's 502"
  shows the reopening, not the old behaviour.
- **Checked by hand:** nothing yet. Stop the dev stack's backend with the
  installed app open on the Fold, then start it again.
