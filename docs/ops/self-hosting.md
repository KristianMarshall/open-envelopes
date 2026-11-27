# Self-hosting: from clone to a running app

**Status: shipped** (2.19.4). The README and `docs/user/guide.md` are the result; this file keeps the reasoning.

Plan, 17 Nov 2026. Our first user outside the team runs their own copy.
Built in v2.19.4 (17 Nov 2026); AGENTS.md ("Self-hosting", under
Environment Variables) says where things are.

## Goal

Someone with Docker clones the repo, runs one setup command and one
`docker compose` command, opens `http://localhost:3880`, registers with a
passkey and has an empty budget, with no Node, no MySQL and no reading of
AGENTS.md.

## Decisions (17 Nov 2026)

1. **Their own install.** Each install holds one person's budget: the
   budget tables have no user column and registration closes after the first
   account (`passkey.service.js`). Accounts for several people on one server
   would be a separate, much larger rework, not part of this.
2. **MUI X license:** they bring their own key (`VITE_MUI_LICENSE_KEY`) or
   accept MUI's watermark. The README says which parts are MUI X Premium and
   that a key ends up in the built JavaScript.

## What stands in the way today

- **No README** and no `.env.example` anywhere; the three `.env` files are
  only on our machines (root `.env` for compose, `eb-backend/.env`,
  `eb-frontend/.env`). The root one still has a dead `VITE_APP_BACKEND_KEY`,
  the backend one dead `PLAID_*` keys.
- **The compose file with its own database** (`docker-compose-localDb.yml`):
  - uses `mysql:latest`, while dev, prod and the tests run MariaDB 12.0.2
    (whose strict mode we test against);
  - logs the backend in as `${MYSQL_USER}` with the root password, so
    `MYSQL_USER` must be `root` or it fails;
  - has no defaults: every port, name and secret must be set by hand;
  - publishes the database and backend ports to the host, which a self-hoster
    doesn't need.
- **Secrets:** `SESSION_SECRET`, the database password and (for the
  assistant) `ASSISTANT_SECRET_KEY` must be made up by the user.
- **`.dockerignore` doesn't exclude `.env`:** a local `docker compose build`
  copies `eb-backend/.env` into the backend image, and Vite reads
  `eb-frontend/.env` during the frontend build (a stray license key would be
  baked in). Portainer builds from git, so prod is unaffected.
- **Passkeys need a secure context:** `http://localhost` works, but
  `http://192.168.x.x:3880` from another device does not, and the passkey is
  tied to the host name in `CORS_ORIGIN` (the WebAuthn RP ID). Anyone who
  wants to use it from a phone needs HTTPS behind a reverse proxy. The README
  must say this up front, or the first "Register" fails with a browser error.
- **Registration on a fresh install works**, but the sign-in page opens on
  "Sign In", and only the small "Register" link switches over. A first-time
  user doesn't know they should register.

## Plan

### 1. Compose for self-hosting (`docker-compose-localDb.yml`)

Kept under its name (the dev and prod Portainer stacks use the other two
files, which don't change).

- `mariadb:12.0.2`, with `MARIADB_ROOT_PASSWORD` from `.env` and the
  backend logging in as root (no separate `MYSQL_USER` to get wrong).
- Defaults for everything but secrets: `VITE_APP_PORT` 3880 (3000 for an
  `.env` made before v2.28.1, which has no line for it; setup asks for another
  when a new install finds it taken), `BACKEND_PORT` 3003, `MYSQL_DATABASE`
  `envelopebudget`, `CORS_ORIGIN`
  `http://localhost:${VITE_APP_PORT}`, `NODE_ENV` `production`.
- Only the frontend's port is published; the backend and the database are
  reached inside the compose network.
- `restart: unless-stopped` on all three; the named volume stays.

### 2. `.env.example` files and a setup script

- **`.env.example`** (root, for compose): the two required secrets, the
  optional settings commented out with one line each (port, public URL,
  assistant, MCP, MUI key), grouped like the compose file.
- **`eb-backend/.env.example`** and **`eb-frontend/.env.example`**: for
  development without Docker (`yarn start`, `yarn dev`), matching the
  variable lists in AGENTS.md.
- **`scripts/setup.sh`** (bash and `openssl`, both on any Linux or Mac, and
  in WSL or Git Bash on Windows): copies `.env.example` to `.env` unless one
  exists, and fills `SESSION_SECRET`, `MARIADB_ROOT_PASSWORD` and
  `ASSISTANT_SECRET_KEY` with random values. It prints the next command.
  Re-running it never overwrites an existing `.env`.
- `.dockerignore`: add `.env*` (except `.env.example`) to both.
- Remove the dead keys from our own `.env` files (you do that; I don't
  touch them).

### 3. Sign-in page on a fresh install

- `GET /api/register/open` (public, in `Auth.route.js`): `{ open: true }`
  while the database has no user.
- The sign-in page asks once on load; when open it starts in Register mode
  with a line saying "No account yet: register with a passkey to start your
  budget." When closed, the Register link is hidden, since it can only fail.
- Tests: the API answer in `specs/api.spec.js` (closed, since the test
  database has its user), a unit test if any logic is worth one, the
  sign-in page's ARIA snapshot re-recorded (the Register link goes).

### 4. README.md and a user guide

**README.md** stays short, setup first:

1. One paragraph on what it is, one screenshot (the Dashboard).
2. **Quick start:** requirements (Docker with Compose, a browser with
   passkeys), then `git clone`, `./scripts/setup.sh`,
   `docker compose -f docker-compose-localDb.yml up -d --build`, open
   `http://localhost:3880`, register.
3. Links: "How to use it" (the guide below) and "Development" (AGENTS.md).
4. After that, the extra setup information: demo data
   (`docker compose ... exec backend node scripts/demoData.js` on a new
   database), using it from other devices (HTTPS behind a reverse proxy,
   `CORS_ORIGIN`, and why: passkeys), the assistant, the MCP server, the MUI X
   license key, updating (`git pull`, the same `up -d --build`; migrations
   run on start) and backups (`mariadb-dump`).

**`docs/user/guide.md`**, a short guide to using the app, one section per page
with a screenshot and a few sentences on what it is for: the envelope idea
(money in the bank is split into envelopes; spending comes out of one),
first steps (accounts, envelopes and monthly budgets in Settings, the
starting balance in Available to Budget), then Transactions, Got Paid and
Envelope Transfer, the Dashboard, Net Worth, Account Reports, undo, the
assistant, and the phone layout. Screenshots come from the demo data
(`scripts/demoData.js`) on the stack step 5 starts, at desktop size, saved
in `docs/user/images/`. The demo data has no investments, so the Portfolio's
come from the e2e seed.

### 5. Check it end to end

A fresh `git clone` into a temporary folder with no `.env` and no
`node_modules`, the README's commands only, then in the browser pane:
register at `http://localhost:3880`, add an account and a transaction,
restart the stack and sign in again. Then the demo data step on a second
clone, which also gives the guide its screenshots. This is the acceptance test; anything I had to do that the README
doesn't say is a bug in the README.

## Found while checking it

- The `/login` page crashed right after a successful sign-in or
  registration (it has no dialog to close); it now goes to the Dashboard.
- The sign-in dialog stays mounted, so it now asks whether registration is
  open each time it opens (after the first account is made it would still
  have offered Register).
- A new database's first start logged an SQL error stack for the
  `schemaVersion` table it was about to create; that check no longer logs.

## Not in scope

- Several users on one install.
- Prebuilt images on a registry (GHCR): building from the clone takes a few
  minutes but needs nothing else. Worth doing if more people self-host.
- A Windows-native setup script.

## Estimate and order

About a day and a half with the guide. Steps 1, 2 and 4 are one piece (I do it: the README describes
the compose file and the script); step 3 is independent and goes to one
agent in a worktree. Step 5 last, on the merged result. Patch version bump
at the end (2.19.4).
