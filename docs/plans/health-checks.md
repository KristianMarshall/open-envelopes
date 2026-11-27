# Docker health checks

**Status: plan for review (27 Nov 2026).** Nothing is built. The open
questions are at the end. Noted first in
[backups and auto-updates](backups-and-auto-updates.md) ("Later").

## Goal

Docker knows whether each container *works*, not only whether its process
is running:

- the containers start in order, each once the one it needs is ready;
- `docker compose ps`, Docker Desktop and Portainer show "healthy" or
  "unhealthy";
- the update and restore scripts use Docker's own "wait until healthy"
  instead of their own loop.

What health checks can't do by themselves: plain Docker (Compose, Docker
Desktop, Portainer's Compose stacks) doesn't restart an unhealthy container.
Only Swarm and Kubernetes act on "unhealthy". `restart: unless-stopped`
already covers a crash, where the process exits. Acting on a container
that is running but stuck needs something that watches; that's phase 2, and
a decision for later.

## What exists today

- **No health checks**, and `depends_on` only orders the *starting* of
  containers. The backend can start before MariaDB accepts connections
  (`connectDatabase` retries), and nginx before the backend listens, which
  gives a few seconds of 502s after every start.
- **`update.sh`** has its own loop (`app_answers`): up to 10 minutes of
  `wget http://127.0.0.1/api/register/open` through the frontend container.
  `restore.sh` doesn't wait at all.
- **The backend listens only after its migrations have run**
  (`startServer` in `index.js`), so "it answers" already means "it's ready".

## Design

### Phase 1: the checks (about half a day)

**A health route in the backend:** `GET /api/health`.
- It answers `200 { ok: true }` after a `SELECT 1` on the pool, or `503 { ok:
  false }` when the database doesn't answer within 3 seconds.
- It's mounted before the session middleware and the rate limiter, so a
  check never touches the sessions table or anyone's rate limit.
- It's public, but says nothing about the budget: a stranger learns only
  that it's up.
- `/api/register/open` stays as it is. It reads the `user` table, and the
  name is about registering, not health.

**The checks** (`docker-compose-localDb.yml`):

| Service | Check | Every | Grace on start |
| --- | --- | --- | --- |
| `backend` | `node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"` (Node 24 has `fetch`; nothing new in the image) | 30 s, 3 failures | 10 min (migrations) |
| `frontend` | `wget -qO /dev/null http://127.0.0.1/` (nginx's own page; `wget` is in the image) | 30 s, 3 failures | 30 s |
| `mysql` | `healthcheck.sh --connect` (MariaDB's own script; checked here: `--connect` needs no password, while `--innodb_initialized` needs a check user that older volumes don't have) | 10 s, 5 failures | 1 min |
| `tailscale` (question 1) | Tailscale's own endpoint: `TS_ENABLE_HEALTH_CHECK=true`, `TS_LOCAL_ADDR_PORT=127.0.0.1:9002`, `wget -qO /dev/null http://127.0.0.1:9002/healthz` (healthy once the machine has a tailnet address, so it turns unhealthy when it's signed out, e.g. by key expiry; checked here with v1.104.7: signed out, it answers 503) | 60 s, 3 failures | 2 min |
| `backup`, `updater` | none: they report through the status folder, which Settings shows | | |

**Start order:** `depends_on` with `condition: service_healthy`. The backend
waits for MariaDB and the frontend for the backend. That ends the
start-up 502s. While the backend runs its migrations, the address doesn't
answer at all instead of showing an error page; it's the same few seconds
either way.

**Prod** (`docker-compose-prod.yml`): the same backend and frontend checks,
and the frontend waits for the backend. Its database isn't in the stack, so
there's no database check (the backend's check covers it). Portainer shows
the health of both. Dev (`docker-compose.yml`) stays as it is.

**The scripts:**
- `update.sh` replaces its loop with
  `docker compose up -d --no-build --wait --wait-timeout 600`, for the new
  version and for the check after going back. `--wait` fails when a
  container turns unhealthy or exits, so a broken release is noticed in
  about 2 minutes instead of 10 (after the grace period, three failed
  checks). A release that is still migrating gets the whole 10 minutes.
- `restore.sh` and `start.sh` use `--wait` too, so "Restored." and the
  setup's final address are printed only once the budget works.
- The Compose in the setup image (5.x) has `--wait`. A Git checkout uses
  the computer's own Compose, which has had it since 2.1 (2021).

**Tests:**
- an API test for `/api/health`, including that it answers without a
  session;
- here: `docker compose config` for the three files; the MariaDB and nginx
  checks against the real images; the update script's rollback against a
  stand-in backend whose check fails, as in the backups plan.
- Only a real install shows the backend's check with the real image (it
  can't be built here) and Tailscale's.

### Phase 2: acting on "unhealthy" (later; question 2)

The updater already has the Docker socket. Each 10-minute pass could:

- **Report:** write each container's health to `updater.json`, so Settings
  > Display says, for example, "Tailscale is signed out: your address isn't
  working" or "The app isn't answering".
- **Restart:** restart a backend that has been unhealthy for 20 minutes (two
  passes), at most once an hour, and record it for Settings ("The app
  stopped answering and was restarted at 3:12 a.m.").

This only helps installs with automatic updates on, since only they have
the updater. It needs another half day.

Why it isn't in phase 1: in practice, the backend stopping while still
running is rare. Its database pool reconnects by itself, and a crash
already restarts it. The likelier failure is the database being down, and
restarting the backend doesn't fix that. Phase 1's "healthy/unhealthy"
shows whether phase 2 is worth it.

## Effort

| Phase | What | Effort |
| --- | --- | --- |
| 1 | `/api/health`, the checks and start order in the all-in-one and prod files, `--wait` in update, restore and start, README troubleshooting line, AGENTS.md, tests | about half a day |
| 2 | (if wanted) the updater reports health to Settings and restarts a stuck backend | about half a day |

## Open questions

1. **Tailscale's check in phase 1?**
   - **Yes (recommended):** it's the one that catches "the address stopped
     working" (signed out, key expiry). In phase 1 it only shows in Docker;
     phase 2 would put it in Settings.
   - No: only the app's own containers.
2. **Phase 2:**
   - **Decide later (recommended),** once phase 1 has run for a while.
   - Report only (Settings shows what's unhealthy).
   - Report and restart a stuck backend.
3. **Prod gets the backend and frontend checks:**
   - **Yes (recommended):** Portainer shows them, and deploys start in
     order.
   - No, the all-in-one install only.
