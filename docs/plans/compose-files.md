# Tidy up the compose files

**Status: plan, waiting for the open questions (2026-12-01).**

## What there is today

| File | Who runs it | Database | Services | Lines |
| ---- | ----------- | -------- | -------- | ----- |
| `docker-compose-localDb.yml` | Every self-hosted install (README, setup image, `start.sh`, `update.sh`, `restore.sh`, `tailscale.sh`); published in the setup image | Its own MariaDB | `backend`, `frontend`, `mysql`, `backup`, `tailscale` (profile), `updater` (profile) | 205 |
| `docker-compose-prod.yml` | The prod Portainer stack | An outside one (`MYSQL_HOST`) | `prod-backend`, `prod-frontend`, `prod-backup` | 117 |
| `docker-compose.yml` | The dev Portainer stack (until now) | An outside one | `backend`, `frontend` | 58 |
| `docker-compose-runner.yml` | The deploy runner's own stack | none | `github-runner` | 33 |

**The problems:**

- **Dev has drifted from prod.** `docker-compose.yml` has no backup service,
  no status volume, no backups mount, no health checks and no restart policy.
  So dev doesn't test what prod runs: device backups' restore can't be tried
  there, and a health-check or backup change reaches prod untested.
- **The backend's list of variables is written three times** (dev, prod,
  self-hosted). AGENTS.md says a new variable goes in all three, and that is
  how they drift: dev's still says "backups: none in dev".
- **The names don't say what differs.** "prod" is really "with an outside
  database, behind SWAG", which is what dev wants too; "localDb" is "the
  self-hosted install".
- The runner's file is a different thing (it deploys the others) and is fine
  on its own.

## The plan

### Phase 1: dev runs prod's file (half a day, mostly yours)

You're already trying it. What it needs:

- The dev stack points at `docker-compose-prod.yml`, with dev's own stack
  variables (its database name, `CORS_ORIGIN`, `FRONTEND_PORT`,
  `BACKEND_PORT`, `BACKUP_DIR`).
- Two stacks from one file on one Docker host don't collide: Compose prefixes
  containers, networks and volumes with the stack's name, so dev's
  `prod_backups` and `status` volumes are its own. Only host ports and host
  folders are shared, so dev needs its own `FRONTEND_PORT`, `BACKEND_PORT`
  and `BACKUP_DIR` (or none, for the volume).
- **Then `docker-compose.yml` is deleted**, with its mentions (AGENTS.md's
  "add a variable to all three", the health-checks and backups docs,
  `Health.route.js`'s comment, the localDb file's header).

### Phase 2: names that say what they are (an hour, plus a path change in both stacks)

Recommended:
- `docker-compose-prod.yml` becomes **`docker-compose-server.yml`**: the app
  on a server that already has its database and a proxy (your dev/stage and
  prod).
- Its services lose the `prod-` prefix (`backend`, `frontend`, `backup`), like
  the self-hosted file's. That's only safe if nothing outside the stack names
  them (SWAG reaching `prod-frontend` by container name, for instance):
  question 1.
- `docker-compose-localDb.yml` keeps its name. Every self-hosted install has a
  copy, and `update.sh`, `restore.sh` and the updater name it; renaming it
  means a migration step in the setup image for no gain to the user.
- The prod backend's published `BACKEND_PORT` goes (nginx reaches it inside
  the stack), unless you use it: question 2.

### Phase 3: one list of backend variables (spike first, about a day)

Make the server file reuse the self-hosted file's services with Compose's
`extends` (`extends: { file: docker-compose-localDb.yml, service: backend }`)
and override only what differs (the database, the build-only images, the
ports), so a new variable is added once. To find out first, in a spike:
- what `extends` copies and what it leaves out (`depends_on` on `mysql`,
  which the server file mustn't have; `profiles`);
- whether Portainer's Git stacks follow `extends` to another file in the
  repository (they clone the whole repository, so it should);
- whether the result is easier to read than two plain files. If the
  overrides end up as long as the service, two files with a test that their
  variable lists match is the plainer answer, and that's the fallback: a
  unit test in `eb-backend/test/` that reads both files and fails when a
  backend variable is in one and not the other.

A single file with profiles (the self-hosted install as the default, the
outside database as a profile) was considered and set aside: it changes
every self-hosted install's file and its `depends_on` on the database for
your two stacks' sake.

### Not changing

- `docker-compose-runner.yml`.
- The images, the setup image and its scripts (beyond comments), unless
  phase 3's `extends` touches the self-hosted file.

## Effort

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | Dev on prod's file; delete `docker-compose.yml` and its mentions | half a day (the stack change is yours) |
| 2 | Rename to `docker-compose-server.yml`, drop the `prod-` prefixes and the published backend port | 1 hour, plus the path in both stacks |
| 3 | One list of backend variables: `extends` spike, else a test that the lists match | about a day |

## Before it reaches master (your stacks)

- Both stacks' compose path: `docker-compose-server.yml` (phase 2).
- If the services are renamed: anything that names `prod-frontend` or
  `prod-backend` (SWAG's config, a Portainer webhook, a script).
- Dev's own `FRONTEND_PORT`, `BACKEND_PORT` and `BACKUP_DIR` (phase 1). The
  prod file publishes the frontend on `FRONTEND_PORT`, where the old dev file
  used `VITE_APP_PORT`: a stack moved over without it gets a random port, and
  the proxy answers 502 (seen on dev, 2026-12-02).
- Plus the device-backups checklist (`docs/features/device-backups.md`, "Changes
  to the user's own stacks (prod)"), which applies to both stacks once dev runs the same
  file.

## Open questions (recommended answer first)

1. **How does SWAG reach dev and prod?** By host IP and port (then the
   `prod-` prefixes can go), or by container name on a shared Docker network
   (then they stay, or SWAG's config changes with them)?
2. **Is prod's backend port (`BACKEND_PORT` published on the host) used by
   anything?** Recommended: drop it; nginx in the frontend container reaches
   the backend inside the stack.
3. **The name:** `docker-compose-server.yml` (recommended), or keep
   `docker-compose-prod.yml` (no path change in Portainer, but the name
   stays misleading for stage).
4. **Phase 3:** try `extends`, falling back to a test that keeps the lists
   in step (recommended); or go straight to the test; or skip it.
