# A new version on the next refresh, and Update now

**Status: planned, waiting for a go**

Two problems, seen with v2.31.0's automatic update:

1. After an update, a **regular refresh still showed the old version**. Only a
   hard refresh showed the new one.
2. An update waits for the night (2 to 5 a.m.); there is **no way to install
   one now**.

Decisions (the user, 2026-11-28):

- New version in the browser: **reload when safe**. The app reloads by itself
  right after it opens or is refreshed, and when you come back to it, as long
  as nothing is being edited. Otherwise the top bar shows "Reload to update".
- **Update now** goes in the top bar's update box and in Settings > Display
  and updates. Both ask first, then show "Updating…" until the new version is
  back.

## 1. A new version on the next refresh

### Why it happens

`vite.config.js` uses `registerType: "autoUpdate"` and never imports
`virtual:pwa-register`, so the plugin injects `/registerSW.js`, which only
calls `navigator.serviceWorker.register("/sw.js")`. Nothing reloads the page.

- A regular refresh is answered by the **old** service worker from its
  precache (the old `index.html` and old assets). The browser fetches `sw.js`
  during that navigation, finds the new one and installs it, and with
  `skipWaiting` it takes over at once. But the page on screen is already the
  old one: it takes a second refresh.
- A hard refresh bypasses the service worker, so it got the new files.
- The installed PWA on the Fold has no refresh at all. It looks for a new
  `sw.js` only on a navigation (or once a day), so it can stay on the old
  version until it is closed and opened again.

### The change

- `vite.config.js`: set `registerType: "prompt"` and `injectRegister: false`.
  The new service worker then **waits**, and the app decides when it takes over
  (`updateServiceWorker(true)`: skip waiting, then reload).
- New `Components/Topbar/ReloadNotice.jsx`, mounted in the top bar beside
  `UpdateNotice`. It uses `useRegisterSW` from `virtual:pwa-register/react`
  (part of `vite-plugin-pwa`, so no new dependency). When a new version is
  waiting (`needRefresh`):
  - **Just opened** (within 10 seconds of the page loading): reload at once.
    A regular refresh then shows the new version a moment later, which fixes
    the reported problem.
  - **Coming back** to the app (`visibilitychange` to visible): reload if
    nothing is being edited, else show the button.
  - **Otherwise**: a "Reload to update" button in the top bar (an outlined
    chip-sized button, the one place it shows). Clicking it reloads.
- **"Nothing is being edited"** is `pageIsIdle(document)` in a small pure
  module, `Components/Topbar/pageIsIdle.js`, with unit tests. It is false when
  any of these is true:
  - a dialog is open (`[role="dialog"]`, which covers our edit dialogs and the
    assistant on a phone);
  - a grid row or cell is being edited (`.MuiDataGrid-row--editing`,
    `.MuiDataGrid-cell--editing`);
  - a text field or `[contenteditable]` has the focus;
  - the assistant is answering.

  The check reads the page, not React state, so no page has to report
  anything. Anything it misses still gets the button, never a reload.
- **Looking for a new version:**
  - every hour (`registration.update()` in `onRegisteredSW`);
  - whenever the app comes back to the foreground;
  - once `GET /api/updates` (the main loader) reports a running version newer
    than this page's.
- **nginx** (`eb-frontend/nginx.conf`): `Cache-Control: no-cache` on
  `index.html`, `sw.js` and `manifest.webmanifest`. They are cached only by the
  browser's heuristics today, which can serve a stale `index.html` to a
  browser that has no service worker yet. `/assets/` stays immutable.
- The dev server keeps the service worker (`devOptions.enabled`), so the e2e
  tests run with it. In dev, `needRefresh` only fires when `sw.js` changes,
  which doesn't happen during a run.

### Tests

- Unit tests for `pageIsIdle` and for the decision: reload now, show the
  button, or nothing, given the time since load, visibility and idleness.
- **By hand, here:** build, serve with `vite preview`, open the page in
  Playwright, bump the version and rebuild, then do **one** regular reload and
  check the new version shows. Also: a waiting version with an open dialog
  shows the button instead.
- **You, on the Fold:** the installed app picks up the next version when you
  switch back to it.

Effort: about half a day.

## 2. Update now

### How it works

The backend can't run Docker, on purpose: only the updater container has the
socket. So the button leaves a request in the status folder, and the updater
acts on it.

1. `POST /api/updates/install` (any signed-in user, like the other update
   settings). It is refused with a 400 and a plain message when:
   - the updater isn't reporting (`autoUpdate` is null): "Automatic updates
     aren't set up on this install.";
   - there is no newer version;
   - that version was already rolled back once (`failed-versions`; the
     backend gets to read it through `statusFolder.service.js`).

   Otherwise it keeps the request in memory, `installNow=<version>`, and
   rewrites `update-settings` with it.
2. The backend doesn't save the request in the database, on purpose. The update
   stops the backend, and the new one starts without it, so a request can't
   be acted on twice. If the update fails and is rolled back, `failed-versions`
   stops a retry.
3. `scripts/updater.sh`:
   - The pass runs **every 30 seconds** instead of every 10 minutes. A pass
     only reads a file and asks `docker ps`, so the extra passes cost almost
     nothing, and "Updating…" starts within half a minute.
   - The heartbeat (`updater.json`) is still written each pass, and the
     backend's 30-minute freshness rule stays.
   - New rule: when `installNow` (checked against the version pattern) equals
     `latest`, it skips the night window and the `autoUpdate=1` switch. Update
     now works with nightly installs off.
   - Everything else is unchanged:
     - newer than the running version;
     - not in `failed-versions`;
     - one update at a time, one try per version;
     - the same `docker run … update <version>`, so it takes a backup first
       and rolls back when the new version doesn't start.
4. `GET /api/updates` adds `installing: "<version>" | null` (the request
   in memory), so a second tab shows "Updating…" too, and a second press
   isn't offered.

### Screens

- **Top bar box** (`UpdateNotice.jsx`): when `autoUpdate` isn't null, an
  "Update now" button under the "installs tonight" line. Installs without the
  updater keep the current steps.
- **Settings > Display and updates** (`UpdatesSection.jsx`): the same button
  beside "Install updates automatically at night", shown only while a newer
  version exists.
- Both open one shared `Components/Topbar/InstallUpdateDialog.jsx`:
  - **Asks first:** "Install version 2.32.0 now? The budget is unavailable
    for a few minutes while it updates. A backup is made first." The buttons
    are Cancel and Update now.
  - **Then "Updating to 2.32.0…"**, a dialog that can't be closed. It polls
    `GET /api/updates` every 5 seconds. Failed requests are expected while the
    backend is down, so the dialog doesn't show them as errors, and the polls
    go through a plain `fetch`, not `fetchWrapper`, so no snackbar shows them.
    It finishes when `autoUpdate.last` is newer than the press:
    - **updated:** reloads (the new service worker takes over; the user
      pressed the button, so it's a safe moment);
    - **rolled back** or **needs help:** shows the updater's message, the same
      text as Settings, and a Close button.
  - **After 15 minutes** without an answer: "This is taking longer than
    usual. update.log in the budget's folder says what happened." The dialog
    gets a Close button.
- Other open tabs and devices see the connection drop, as with a nightly
  update. Once the backend is back, part 1 picks up the new version.

### Tests

- **Backend unit tests:**
  - `updateSettingsText` with `installNow`;
  - the request's refusals (`test/statusFiles.test.js`, or a small
    `test/installNow.test.js`).
- **`specs/api.spec.js`:**
  - a refusal with no updater reporting (the e2e status folder is empty);
  - an anonymous 401.
- **`specs/interactions.spec.js`**, in the last test (it already writes the
  status files):
  1. press Update now in Settings and confirm;
  2. check that `update-settings` has `installNow=…`;
  3. write an `update.json` that is newer than the press, then check the
     dialog finishes:
     - for "rolled back", it shows the message;
     - for "updated", it reloads.
- **`updater.sh` against a real Docker**, with stand-in images as for the
  first version: an `installNow` at midday installs, and a request for a
  failed version doesn't.
- **You:** press it once on the real install.

Effort: about a day.

## Docs and version

- AGENTS.md ("Updates and backups"): the request, the 30-second pass and
  the reload rules. The user guide's updates paragraph, copied to
  `eb-backend/Assistant/guides/user-guide.md`.
- The README's "Updating" heading stays, so the box's link still works. Its
  text mentions the button.
- v2.32.0. The first install that has Update now still needs one nightly (or
  manual) update to get it.

## Out of scope

- Update now for installs without the updater (Git checkouts, or
  automatic updates never set up): the box keeps the steps.
- Choosing a version to install, or going back to an older one.
- Restarting containers that are unhealthy (phase 2 of the health checks
  plan).
