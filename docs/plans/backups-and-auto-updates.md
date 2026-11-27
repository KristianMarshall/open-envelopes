# Nightly backups and automatic updates (with rollback)

**Status: plan for review (27 Nov 2026).** Nothing is built yet. The open
questions are at the end.

## Goal

A novice's budget looks after itself:

1. **Backups:** a copy of the database every day, as plain files they can
   see and copy, and one command that puts a copy back.
2. **Safe updates:** any update, by hand or automatic, first makes a backup.
   If the new version doesn't start, the update goes back to the old version
   and the old data by itself.
3. **Automatic updates** (opt-in, prebuilt installs only): a new version
   installs itself at night, using the same safe update. The app says what
   happened.

The update notice (already built) stays as it is. With automatic updates
on, its box says "Installs automatically tonight" instead of the steps.

## Why not an off-the-shelf updater

Watchtower, the usual one, only pulls new images and restarts containers.
It doesn't make a backup, it doesn't check that the app came back, and it
can't undo a database migration. It's also no longer actively maintained.
Our update is a few dozen lines of shell built on Compose, in the setup image
we already publish.

## Design

### 1. Backups (every install, both flows)

- **A `backup` service** in `docker-compose-localDb.yml`, on in every
  install (no profile). It uses the `mariadb:12.0.2` image the stack already
  has, which includes `mariadb-dump`, so there is nothing new to download.
  It runs `scripts/backup.sh`, mounted read-only from the install's folder.
  It has no Docker socket and no published port.
- **`scripts/backup.sh loop`**: waits for the database. Then, every hour, it
  makes a dump if the newest one is more than 24 hours old. Laptops are often
  off at night, so "a day since the last one" works better than a fixed
  time. `scripts/backup.sh now [label]` makes one at once; updates use it.
  - Command: `mariadb-dump --single-transaction --routines --triggers`, piped
    to gzip, written to a temporary name and renamed when complete, so a
    dump that was cut off never looks finished. Names look like
    `budget-2026-11-27-0302.sql.gz`, or
    `budget-2026-11-27-0302-before-2.29.0.sql.gz` for an update.
  - **The password** goes in `MYSQL_PWD`, never on the command line (so
    `ps` doesn't show it).
  - **Left out:** the rows of `sessions` and `oauthStore`. They are sign-in
    cookies, MCP refresh tokens and the OAuth signing key: anyone with a copy
    of a backup could use them against a running budget. The backend
    recreates both tables when it starts. After a restore, everyone signs in
    again and MCP apps reconnect. Passkeys are kept.
  - **Kept** (grandfather-father-son): every dump of the last 7 days, the
    newest of each week for the 4 weeks before, and the newest of each month
    for the 12 months before (about 23 files for a year), plus the
    before-update ones from the last 90 days. A budget's dump is a few MB
    compressed. The rule is a small function in `backup.sh`, tried here
    against made-up file names.
  - **Status:** after each run it writes a small JSON file to the shared
    `status` volume (below): the time, the file, and success or the error.
- **Where:** `${BACKUP_DIR:-./backups}`, a folder inside the budget's folder,
  bind-mounted, so the backups are ordinary files. The README suggests
  copying the folder somewhere else from time to time, or pointing
  `BACKUP_DIR` at a synced folder (OneDrive, Dropbox, iCloud). A backup on the
  same disk doesn't survive a dead disk. Sync only `backups`, not the whole
  folder: `.env` holds the secrets. `backups/` goes in `.gitignore` and
  `.dockerignore`.
- **Restore:** `scripts/restore.sh <file>` lists what it will do and asks
  you to type `yes`. Then it stops the backend, drops and recreates the
  database, loads the dump and starts the backend again. Migrations run if
  the dump is older than the app. The Docker-only install runs it through the
  setup image (`... envelope-budget-setup restore backups/<file>`). The
  entrypoint gets a `restore` step. The README gets "Restore a backup".
- **Prod** (`docker-compose-prod.yml`, decided 27 Nov 2026): the same
  `backup` service, pointed at the existing database (`MYSQL_HOST`,
  `MYSQL_USER`, `MYSQL_PASSWORD`), with `BACKUP_DIR` set in the Portainer
  stack to a folder on the server (a relative path is awkward there). The
  database user needs the dump's privileges (`SELECT`, `SHOW VIEW`,
  `TRIGGER`, `LOCK TABLES`, and `SHOW CREATE ROUTINE` for the procedures);
  the plan's build checks which ones are missing. Restoring prod is a
  documented manual step in `docs/ops/`, not `restore.sh`. The dev stack
  (`docker-compose.yml`) gets no backups. Prod gets no automatic updates
  (Portainer deploys it).
- **Settings > Display** gets a line under a new "Updates and backups"
  heading, wherever a backup service reports (the all-in-one stack and
  prod): "Last backup: today, 3:02 a.m. (30 kept in the budget's `backups`
  folder)". If the last attempt failed, it shows an orange warning with the
  error instead. A backup that fails without anyone noticing is the usual
  way backups let people down.

### 2. The host-path knot (Docker-only install)

In the Docker-only install, Compose runs inside the setup container, where
the budget's folder is `/budget`. A relative bind mount like `./backups`
would then mean `/budget/backups` on the host, which is wrong. Compose needs
the folder's real path on the host.

**Fix:** `setup/entrypoint.sh` asks Docker for it, with no change to the
command people type. The container's own mount of `/budget` has the real
path as its source:
`docker inspect "$HOSTNAME" --format '{{range .Mounts}}{{if eq .Destination "/budget"}}{{.Source}}{{end}}{{end}}'`.
The entrypoint saves it in `.env` as `BUDGET_DIR`, and the compose file
mounts `${BUDGET_DIR:-.}/backups` and `${BUDGET_DIR:-.}/scripts`. On the host
(the Git flow) `BUDGET_DIR` is unset, so `.` means the same thing as before.
Docker Desktop reports a path of its own on Windows
(`/run/desktop/mnt/host/c/...`), which it accepts as a mount source; this
needs your check on Windows.

### 3. A safe update (both ways of starting one)

**Pinned versions.** The compose file names the images as
`...-backend:${APP_VERSION:-latest}` (also the frontend). An update sets
`APP_VERSION` in `.env` to the exact version. Going back means setting it
back, with no retagging tricks. The workflow also adds the label
`org.opencontainers.image.version` to each image, so the running version
can be read from the container even while `APP_VERSION` is unset.

**`scripts/update.sh <version>`**, one procedure for both ways:

1. Download the new images while the budget keeps running
   (`APP_VERSION=<new> docker compose pull`).
2. Stop the backend, so nothing changes during the backup.
3. `backup.sh now before-<new>`. If the backup fails, start the backend
   again and stop: no update without a backup.
4. Set `APP_VERSION=<new>` and run `up -d`. The backend runs its migrations
   as it starts.
5. **Check:** wait up to 10 minutes for `/api/register/open` to answer
   through the frontend's nginx (`compose exec frontend wget`, as
   `tailscale.sh` does). The backend only listens once its migrations have
   run, so an answer means the new version works.
6. **If it fails, roll back:** set `APP_VERSION` back, stop the backend,
   restore the before-update dump (the app was down since step 2, so nothing
   is lost), run `up -d`, and check again. Then record "version X failed,
   rolled back" in the status, so tonight's run doesn't try X again. A newer
   version gets tried normally. If even the rollback fails, it records
   "needs help" with the restore command.
7. Remove the old version's images, so they don't pile up on the disk.

The output goes to the screen and to `update.log` in the budget's folder
(the last 500 lines).

**By hand:** running the setup command again (or `./scripts/setup.sh`)
updates as now. `start.sh` uses `update.sh` when the stack is already
running and a newer version exists. It also clears `APP_VERSION`, so "run it
again" always means the newest version. The Git flow builds from the source
and has no images to go back to: there, `start.sh` makes the before-update
backup and doesn't roll back.

### 4. Automatic updates (opt-in; prebuilt installs only)

- **An `updater` service**, behind the compose profile `autoupdate`, using
  the setup image. The setup turns the profile on (`COMPOSE_PROFILES`
  becomes a list, `tailscale,autoupdate`; `set_env` and the check in
  `setup.sh` learn to add to it). It's a loop that wakes every 10 minutes.
  If automatic updates are on, a version newer than the running one is
  published, the time in your time zone is between 2 and 5 a.m., and that
  version hasn't failed before, it starts the update.
- **It updates from a fresh container, not from itself.** Compose can't
  replace the container it runs in (it would stop itself halfway). So the
  loop starts a one-off container from the new version's setup image:
  `docker run --rm -d --name envelope-budget-update ... envelope-budget-setup:<new> update <new>`.
  That container runs `update.sh` and then replaces the `updater` service
  too. As a bonus, the update always runs the newest version of the update
  scripts.
- **Settings > Display** ("Updates and backups"): an "Install updates
  automatically at night" switch, shown only while the updater is running
  (it writes a heartbeat). Under it: "Updated to 2.29.0 on Nov 26", or
  "The update to 2.29.0 didn't start, so the budget went back to 2.28.0.
  See update.log in the budget's folder."
- **How the app and the updater talk:** through a small shared volume,
  `status`, never over the network and never through the Docker socket.
  - The backend writes `settings.json`: the switch, your browser's time zone
    (saved along with the switch), and the newest published version (which
    its update check already knows).
  - The updater and the backups write `updater.json` and `backup.json`.
  - The backend only reads and writes those files. It never gets the Docker
    socket.

### Security

- **The Docker socket is the same as root on the computer.** Only the
  updater has it, and only once someone opts in. It has
  `network_mode: none` (Docker itself downloads the images, not the
  container), no port, and no way to be reached.
- **It treats the shared files as untrusted.** A compromised backend can
  write them. The updater only reads three things from them:
  - a true/false switch;
  - a time zone, matched against `^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$`;
  - a version, matched against `^[0-9]+\.[0-9]+\.[0-9]+$`, and only ever
    higher than the running one.

  The image names are fixed in the script, never taken from a file. So at
  worst a compromised backend can make it install one of our own published
  versions early.
- The backups hold the whole budget unencrypted, like the database's own
  files. The README says where they are and to keep them private. Session
  cookies and tokens are left out (above).

## Phases and effort

| Phase | What | Effort |
| --- | --- | --- |
| 1 | Backups: the service (also in prod), `backup.sh`, `restore.sh`, `BUDGET_DIR`, the entrypoint's `restore`, the status file and the line in Settings, README "Backups" and "Restore a backup" | about 1 day |
| 2 | Safe updates: `APP_VERSION`, the version label in the workflow, `update.sh` with backup, check and rollback, `start.sh` using it | about 0.75 day |
| 3 | Automatic updates: the `updater` service and profile, the setup question, the shared settings, the switch and status in Settings, the notice's "installs tonight" | about 1 day |

About 2.75 days in all, a little more than my earlier 1.5 to 2 days. The
rollback, the host path and the status in Settings each add some. Each phase
works on its own and can ship on its own.

## Later (not in this plan)

- **README: "Advanced: your own reverse proxy"**, for people who run SWAG,
  Caddy or Traefik already: joining the proxy's Docker network instead of
  publishing port 3000, a sample SWAG config (with the MCP paths), and
  `CORS_ORIGIN` and `TRUST_PROXY_HOPS=2`. The current short section in
  "Using it from other devices" stays until then. Also on the status board.

## Tests

- **Here:** unit tests for the backend's status and settings files; API
  tests for the new routes; a page test for the "Updates and backups"
  section with fake status files. The shell scripts are tested against a
  real Docker:
  - a backup and a restore, end to end, with MariaDB;
  - a "bad release": a fake image tagged as a newer version, which exits at
    once, so the check fails and the rollback has to bring back the old
    version and its data;
  - the updater's time window and its "failed before" skip, with fake files.
- **Only you can check:**
  - the Windows path in `BUDGET_DIR`, and a backup file appearing in the
    folder on Windows and on Linux;
  - a real update between two published versions;
  - a restore on your own install.

## Open questions

1. **When do automatic updates install?**
   - **Between 2 and 5 a.m. in your time zone (recommended).** It's quiet
     then. A computer that's off at night doesn't update, and the dot still
     shows.
   - Any time once a day: about a minute of downtime, perhaps while you're
     using it.
2. **On or off by default?**
   - **The setup asks, with yes as the default answer (recommended).** You
     can change it later in Settings.
   - Off until turned on in Settings.
   - On, without asking.
3. ~~Where do the backups go?~~ **Decided:** a visible `backups` folder in
   the budget's folder, also so someone can take their data elsewhere.
4. ~~How many are kept?~~ **Decided:** 7 daily, 4 weekly, 12 monthly.
5. **The Git flow:**
   - **Backups yes, automatic updates no (recommended).** You update with
     `git pull`.
   - Both. That would mean building on the machine at night.
6. ~~The backup line in Settings > Display?~~ **Decided:** yes, with a
   warning when the last backup failed; prod gets backups and the line too.
