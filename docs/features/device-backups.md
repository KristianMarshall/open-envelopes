# Backups on the household's devices, and restore in the app

**Status: shipped (phases 1 to 3, v2.35.0 to v2.37.0, on prod since
v2.38.0); phases 4 and 5 dropped (2026-12-02, see "Phase 4" below).** Follows
[backups and auto-updates](../plans/backups-and-auto-updates.md), which made the
nightly backups.

## The problem

The nightly backups live in the backups folder on the server. A dead disk,
a stolen server or a bad `rm` takes the budget and every backup with it.
Copying the folder somewhere else is left to the person running the server,
and most won't do it.

## The idea

Every phone and computer that opens the installed app keeps a copy of the
newest backup in its own storage, without asking. When the server is lost,
any of them can put the budget back on a new install, from the app.

1. **A copy on each device, automatically** (phase 2): the app checks for a
   newer backup when it opens and saves it in the browser's private file
   storage for the site (the [origin private file system][opfs], OPFS). No
   prompt, on the Fold and the desktop alike.
2. **Download now** (phase 1): Settings lists the server's backups with a
   Download button, for a copy you keep yourself.
3. **Restore from a file, in the app** (phase 3): on a fresh install's first
   screen and in Settings.
4. **In the background, while the app is closed** (phase 4, a spike first):
   [periodic background sync][pbs] wakes the installed app now and then.
5. **Into a real folder** (phase 5, a spike first): the
   [File System Access API][fsa] writes each copy into a folder you picked
   once (OneDrive, Dropbox, Downloads). Last, because Chrome may ask again
   on later visits, which would annoy people; a test on the Fold decides.

Every copy that leaves the server is **encrypted with the household's
passphrase**, so a lost phone gives away nothing.

## Encryption

- **The passphrase** is set in Settings (below) by any member, at least 12
  characters, and written down: losing it makes the device copies useless.
  The server's own backups folder stays as it is (plain files), so the
  server can always be restored from there without it.
- **The key:** PBKDF2-SHA256 (600,000 rounds, a random 16-byte salt) turns
  the passphrase into a 256-bit key. PBKDF2 rather than scrypt because both
  Node's `crypto` and the browser's Web Crypto have it, so the browser can
  check a passphrase and a small script can decrypt a file by hand. The
  server keeps the salt and the key (not the passphrase) in `appSettings`
  (migration 033: `backupKeySalt`, `backupKey`, `backupKeySetAt`). Anyone who
  can read the database can read the budget already, so the key there adds
  no exposure, and a restored database keeps it, so devices keep working.
- **The file:** `budget-2026-12-01-0302.sql.gz.enc`: a header (`EBBACKUP1`,
  the salt, a 12-byte IV) then the `.sql.gz` encrypted with AES-256-GCM and
  its tag. A few MB, done in memory. A wrong passphrase or a damaged file
  fails the tag check, so restore says "Wrong passphrase or damaged file"
  before it touches anything.
- **Changing the passphrase** makes a new salt and key. Copies made before
  still need the old one (the header's salt tells them apart; restore says
  "made with an earlier passphrase"). Devices replace their copies with new
  ones on their next check.
- `eb-backend/utils/backupCrypto.js` (pure, unit-tested) does both ways;
  `scripts/decrypt-backup.js <file>` (Node, no dependencies) decrypts one by
  hand, for the README.

## Phase 1: the server side, the passphrase and Download (about 1 day)

- **The backend reads the backups:** the compose files mount the backups
  folder into the backend read-only (`...:/backups:ro`) and set
  `BACKUPS_DIR: /backups`; unset, the feature is off and Settings says
  why. Read-only, so a compromised backend can't delete them.
  **As built:** the answer is `{ available, passphraseSetAt, backups }`
  (each `{ name, size, time }`); a name is checked before the passphrase, so
  any other name is a 404 either way. Prod: the
  `prod_backups` volume or `BACKUP_DIR`, the same as its backup service's.
- **Routes** (`Routes/Backups.route.js`, behind the sign-in gate):
  - `GET /api/backups` answers `{ available, passphraseSet, backups: [{ file,
    time, size }] }`, newest first, only names matching `backup.sh`'s
    pattern.
  - `GET /api/backups/file/:name` sends that backup encrypted, as an attachment
    (`.enc`). 400 without a passphrase, 404 for a name not in the list (no
    paths: the name must match the pattern exactly).
  - `PUT /api/backups/passphrase { passphrase }` sets or changes it.
- **Settings > Backups** (a new section under "This app",
  `Pages/Settings/BackupSettings.jsx`): the passphrase (set or change, with
  "write it down" and a confirm field), the last backup (moved here from
  Display and updates, which keeps a link), the server's backups with
  Download. Plus the user guide and the assistant's `SETTINGS_SECTIONS`.
  **As built:** Display and updates keeps its last-backup line (moving it
  would change that page's snapshots for nothing); Backups lists them all.
- **Tests:** unit tests for the crypto and the name check; API refusals
  (no passphrase, a path in the name, a short passphrase); the e2e backend
  gets a `tests/.backups` folder with one made-up backup.

## Phase 2: a copy on every device (about 1 day)

- `src/Backups/deviceCopies.js`: once per page load, after sign-in and when
  the page is idle, and at most every 6 hours (a time in `localStorage`),
  it asks `GET /api/backups`; when the newest isn't on the device it
  downloads it and writes it into OPFS (`backups/`, through a temporary
  name, then a rename, so a cut-off download never counts), then deletes
  the ones it no longer keeps. It asks for
  [`navigator.storage.persist()`][persist] once, so the browser doesn't
  clear the storage when space runs low (Chrome grants it to installed
  apps).
- **Kept on a device:** the newest, the newest at least a week older, and
  the newest at least a month older (3 files, a few MB each). The week and
  month copies come from the server's list (it keeps weeks and months).
- **What the household sees:** each device reports what it holds
  (`POST /api/backups/devices { deviceID, label, files }`; the ID is random,
  kept in OPFS beside the copies; the label is the browser and system,
  "Chrome on Android", and the user's name). Table `backupDevice` (migration
  033 too). Settings > Backups lists them: "Chrome on Android (Kristian):
  newest from today, 3:02 a.m." and warns when no device has one from the
  last week. A device unseen for 60 days drops off the list.
- **On this device:** "Keep copies on this device" (on by default once a
  passphrase is set; off deletes them), its copies with "Save to a file"
  (a normal download of the `.enc`).
- **Tests:** the keeping rule as a pure function with unit tests; a page
  test that a copy is written and reported (Playwright's Chromium has
  OPFS) and that turning it off deletes it.

**As built (phase 2):** the copies are kept per install
(`backups/<installID>/`, `appSettings.installID`, migration 034 with the
devices table), so a device that opens a new, empty install after the
server was lost keeps the old budget's copies: it only ever deletes copies
of the install it is talking to, and Settings shows the others as "copies of
another budget" (Save to a file, Delete these copies). Opening Settings >
Backups, and changing the passphrase there, checks at once. The device list
marks "this device". Display and updates' last-backup line moved here, and
its section is now "Updates".

## Phase 3: restore in the app (about 1.5 days)

The backend can't restore the database itself (no MariaDB client, and it is
the thing using the database). The backup container can: it already has the
client, the database and the status volume.

- **The request:** `POST /api/backups/restore` takes the raw file
  (`express.raw`, at most 100 MB, as the assistant's attachments do) and
  the passphrase in a header. The backend decrypts and checks it (the tag,
  then `gunzip` and the start of a `mariadb-dump`), writes the plain
  `.sql.gz` to `/status/restore/incoming.sql.gz` and `restore-request`
  (`{ time, file, by }`), answers 202, and from then answers every other
  request 503 "Restoring a backup".
- **The backup container** (`backup.sh loop`) checks for a request every 10
  seconds (backups stay hourly): it makes a `before-restore` backup first,
  restores, deletes the incoming file and writes `restore.json` (`restored`
  or the error, and the old database is put back from the `before-restore`
  backup on a failure).
- **The backend** sees `restore.json`, exits, and Docker starts it again,
  so the migrations run on the restored data (a backup from an older
  version is brought up to date). Prod's backend needs
  `restart: unless-stopped` for that (it has no policy today).
- **The page** (`RestoreDialog.jsx`) asks for the file and the passphrase,
  checks the passphrase in the browser first (Web Crypto, the header's
  salt), says what will happen ("replaces everything; a backup of the
  current budget is made first"; type `restore`), then shows "Restoring…"
  and waits for `/api/health` to answer again, then reloads. Everyone signs
  in again (sessions aren't in backups).
- **On a fresh install:** the first screen (`PasskeySetup.jsx`) gets
  "Restore from a backup" beside creating an account, while registration
  is open, behind the setup code like registration. After it, the restored
  users sign in with their passkeys.
- **Another address:** passkeys are tied to the address. Restored onto a
  new one, nobody can sign in, and registration is closed. So
  `scripts/reset-link.js <name>` (run with `docker compose exec backend`)
  prints a one-time reset link through the same `passkeyLink` code as
  Settings > Users; the restore screen warns when the address differs from
  the one in the backup (`appSettings` keeps the address the app last ran
  at).
- **Tests:** the backend's part in e2e (the upload, the checks, the files
  it writes, the 503) with the e2e status folder; `backup.sh`'s part
  against a real Docker as before (a restore that works, one that fails
  and is put back); the whole flow by hand on the dev site.

**As built (phase 3):** as planned, with these differences.
- Restore works from three places in Settings > Backups: a server backup
  (`POST /api/backups/restore/server { name, passphrase }`, the passphrase
  checked against the household's key), a copy on this device, or a file
  (`POST /api/backups/restore`, the encrypted bytes, the passphrase in
  `x-backup-passphrase`). The fresh install's is `POST /api/register/restore`
  (`x-setup-code` too).
- The request is answered through the status folder: `restore-request.json`
  (`{ time, by }`) beside `restore/incoming.sql.gz`, and `restore.json`
  (`{ time, request, result, error }`, `request` naming the request it
  answers). The backend gives up after 15 minutes without an answer.
- The page waits on a public `GET /api/restore-status` (`idle`, `restoring`,
  `restored` for 10 minutes after the restart, `failed`): the restore replaces
  the sessions, so it can't be signed in.
- No warning about another address before restoring (the backup's address
  isn't known until it is loaded); the restored screen on a fresh install
  showed the reset-link command instead (`scripts/resetLink.js`), until
  v2.57.13 (next section).
- The frontend's nginx takes uploads up to 110 MB on `/api/` (it allowed 1 MB,
  which also cut assistant attachments over 1 MB).
- Also in this round: **Check now** for updates in Settings > Display
  (`POST /api/updates/check`).
- Tested: `backup.sh`'s side against a real Docker (a restore that works,
  one whose SQL fails and puts the budget back, a damaged file); the
  backend's side in e2e up to the hand-over, with the test answering as the
  backup container (a restore that works restarts the backend).

## Another address (v2.57.13)

The reset-link script needs the server's command line, which a hosted family
doesn't have, so a budget moved to another address left nobody able to sign in
(found on 2026-12-27, on the first real move). Now whoever restores can make a
new passkey in the app:

- **The code:** every restore request's 202 answer carries a random one-time
  code (`Services/restoreCode.service.js`). The browser keeps it for that tab
  (`sessionStorage`, `Backups/restoreCode.js`), so it is there after the
  reload; the server keeps only its SHA-256, in `restore-code.json` in the
  status folder, since the database is replaced and the backend restarts. It
  works for an hour from the request, a later restore's replaces it, and a
  restore that failed ends it.
- **The screen** (`Pages/Login/AfterRestore.jsx`): the tab that restored opens
  on "Your budget is back": sign in with your passkey, or "I'm at a new
  address", which lists the household's names. Picking one makes an ordinary
  reset link (`POST /api/restored/link`) and opens it (`/link`). The code ends
  when a reset link makes a passkey, not when the link is made, so someone who
  reloads the page or picks the wrong name isn't locked out. The others get
  reset links in Settings > Users.
- **Who can use it:** only whoever started the restore, who had the file, its
  passphrase and the setup code or a sign-in, and so the whole budget already.
  Any member can make reset links for the others anyway.
- **Tested** on two real installs at two addresses with `backup.sh` in its
  MariaDB image: a fresh install's restore, a restore in Settings on an install
  in use, and the second person's reset link.
- **Not covered:** a restore from the server's command line (`restore.sh`,
  `backup.sh restore`) gives no code, and in the store app, where passkeys
  don't work, the screen isn't shown: `scripts/resetLink.js` stays for both.

## Changes to the user's own stacks (prod)

The user's dev and prod stacks (Portainer, SWAG, an outside database) need
these; a self-hosted install from the README gets them from its compose file.
1. **The backend reads the backups folder:** a read-only mount of what
   the backup service mounts at `/backups` (`${BACKUP_DIR:-prod_backups}:/backups:ro`)
   and `BACKUPS_DIR: /backups`, if the stack's compose isn't the repository's.
   Settings > Backups says "can't see the server's backups folder" without it.
2. **`restart: unless-stopped` on the backend:** a restore ends it so the
   migrations run on the restored data.
3. **The backup service's database user (the stack's `MYSQL_USER`) needs every right on the budget's
   database** for a restore (it drops and recreates it): today it has
   SELECT, SHOW VIEW, TRIGGER, LOCK TABLES and SHOW CREATE ROUTINE.
4. **SWAG's upload limit:** a restore uploads the encrypted backup (about
   1.1 MB): check the site's config has no `client_max_body_size` below
   that.
5. Optional: `BACKUP_DIR` in the stack, so the backups are a server folder
   rather than the `prod_backups` volume.

## Phases 4 and 5: dropped (2026-12-02)

Neither gets the copies out of a phone while the server is down, the case
they are for: the copies are only reachable through the app, and with the
backend down every page fails to load (the service worker still serves the
app). That shipped in v2.39.0 as the "Can't reach the server" screen
([server-unreachable](server-unreachable.md)), which offers this device's
copies with Save to a file, no sign-in needed (they're encrypted). The two
phases as they were planned:

### Phase 4: in the background (spike, about half a day)

- The service worker is Workbox's generated one (`vite.config.js`); add our
  own code with `workbox.importScripts` (or move to `injectManifest` if
  that isn't enough). A `periodicsync` event (tag `backup-copy`, minimum 12
  hours) runs the same check as phase 2. Whether a service worker can write
  OPFS files in Chrome is the first thing to check.
- Chrome decides how often, from how much the app is used, and only for an
  installed app; Android runs it in its maintenance windows. So it is a
  bonus: phase 2's check on opening stays.
- **Spike on the Fold:** register it, leave the phone, see when copies
  arrive (the device list shows it).

### Phase 5: into a folder (spike, about half a day, then decide)

- "Also save to a folder" on a device: `showDirectoryPicker()`, the handle
  kept in IndexedDB, each new copy written there too.
- **Spike on the Fold and the desktop first:** how often Chrome asks again
  (it keeps the permission for installed apps on the desktop, "Allow on
  every visit"; Android support is newer and has reported bugs). If it
  asks every time the app opens, drop it: phases 2 and 4 cover the need.

## Security

- Device copies and downloads are encrypted; the server's own folder stays
  plain (as before; the README says to keep it private).
- Any member can download, keep copies and restore: each can read the
  whole budget already. Restore needs the passphrase and typing `restore`,
  and makes a backup first.
- The download route takes only names from the list (no paths). The
  backend's backups mount is read-only.
- The restore upload is checked (tag, gzip, dump header) before anything
  is written for the backup container, which restores only the one fixed
  file name and reads nothing else from the request.
- On a fresh install, restore is behind the setup code, like registering
  the first account.

## Effort

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | Passphrase, encryption, Download, Settings > Backups | 1 day |
| 2 | A copy on every device, the device list | 1 day |
| 3 | Restore in the app and on a fresh install | 1.5 days |
| 4 | Background copies (spike, then build) | 0.5 day |
| 5 | Into a folder (spike, then decide) | 0.5 day |

About 4.5 days; phases 1 to 3 are the complete backup-and-recovery loop
and were built; 4 and 5 were dropped.

## Decisions (2026-12-01)

- **Copies per device:** 3 (the newest, one a week older, one a month older).
- **Device copies:** on by default once a passphrase is set, with a switch
  per device to turn them off.
- **Who can restore:** any member, with the passphrase.
- **Restoring onto another address:** the reset-link script; since v2.57.13
  also in the app ("Another address").

## Open questions

1. ~~Downloads from Settings encrypted too?~~ Yes (decided 2026-12-01).
2. ~~Prod: does Portainer restart its backend when it exits?~~
   `docker-compose-server.yml` sets `restart: unless-stopped` on it.
   That wasn't enough: the image ran `yarn start` (nodemon), which stayed
   running after the backend exited and waited for a file change, so the
   backend never came back (found on the first real restore, 2026-12-03).
   Since v2.39.1 the image runs `node index.js`, and since v2.39.2 the
   compose files no longer override that with `command: dumb-init yarn start`.

[opfs]: https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system
[pbs]: https://developer.chrome.com/docs/capabilities/periodic-background-sync
[fsa]: https://developer.chrome.com/docs/capabilities/web-apis/file-system-access
[persist]: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist
