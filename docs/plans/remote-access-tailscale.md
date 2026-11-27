# Remote access with Tailscale Funnel

**Status: MVP built (27 Nov 2026): phases 1 and 2, waiting for a test on a real tailnet. Backups are a separate plan later.**

## Goal

A novice installs Docker, runs the setup, and gets a public HTTPS address
(`https://budget.<their-tailnet>.ts.net`) that they bookmark on their phone.
It works from anywhere, with no router changes, no domain to buy, no
certificates and no reverse proxy, and it costs nothing.

This is an MVP to test the idea; polish comes after.

Builds on the self-hosting work (`docs/ops/self-hosting.md`): the same
`docker-compose-localDb.yml`, `.env.example` and `scripts/setup.sh`.

## Decisions (27 Nov 2026)

1. **Tailscale Funnel first.** Cloudflare Tunnel (for people who buy their own
   domain) comes later, as a second optional sidecar on the same pattern.
2. **Public, not tailnet-only.** The point is a link that opens on any phone
   without installing anything. Passkeys are the gate.
3. **Images are built locally for now.** Prebuilt images on GHCR come once
   this works (see "Later").
4. **Daily backups are not part of the MVP** (27 Nov 2026): they get their
   own plan once the concept works. The design sketched below stays as a start.
5. **The registration race is fixed before anything goes public** (a setup
   code, phase 1).

## What the user does (the target README)

1. Make a free Tailscale account (Google, Microsoft, GitHub or Apple sign-in).
2. In the Tailscale admin console: **Settings > Keys > Generate auth key**
   (defaults are fine), and copy it. On **DNS**, note the tailnet name
   (`tail1234.ts.net`) and check that **HTTPS certificates** are on.
3. Run `./scripts/setup.sh`. It asks "Open your budget from anywhere with
   Tailscale? [y/N]", then the auth key and the tailnet name. It writes
   `.env` and prints the address, the setup code and the next command.
4. Run `docker compose -f docker-compose-localDb.yml up -d --build` (the same
   command as today; `.env` turns the Tailscale container on).
5. Open the printed `https://budget.<tailnet>.ts.net`, enter the setup code,
   create the passkey, bookmark it or add it to the home screen.
6. In the admin console's **Machines**, open `budget` and choose **Disable key
   expiry**. Otherwise the address stops working after 180 days.

Step 6 is the one trap left. Tagged devices skip key expiry, but tags need
an edit to the access policy, which is more to explain than one menu item.
Phase 2 checks whether a newer Tailscale makes this unnecessary.

## How it fits together

```
phone ──HTTPS──▶ Tailscale Funnel relay ──(TLS passes through)──▶
  tailscale container (ends TLS, budget.<tailnet>.ts.net certificate)
    ──HTTP──▶ frontend (nginx :80) ──▶ backend :3003 ──▶ mariadb
```

- **Tailscale relays encrypted traffic.** TLS ends in the user's own
  `tailscale` container, so Tailscale can't read the budget.
- **No ports need publishing** in this mode. The frontend's port 3000 stays
  published as today, but passkeys made for the `ts.net` name don't work on
  `localhost`. The README says to use the `ts.net` address.

## Phases

### Phase 1: setup code for the first account (security; about half a day)

**Why.** Registration is open to anyone until the first user exists. Every
`ts.net` certificate is published in Certificate Transparency logs, which
scanners watch, so a stranger could register first and own the install.

- `.env`: `SETUP_CODE`. `setup.sh` makes one for every new install, not just
  Tailscale ones, since any install can be put behind a proxy later: 12
  characters from an alphabet without look-alikes, shown in groups of four
  (`K7QM-3XPD-9TWA`, about 60 bits). It's added to the `backend` environment
  of the three compose files as `SETUP_CODE: ${SETUP_CODE:-}`.
- Backend (`Routes/Auth.route.js`): when `SETUP_CODE` is set,
  `POST /api/register/passkey/options` needs a matching `setupCode` in the
  body (verify needs the challenge only a passing options request saves, so
  it isn't checked twice), or they answer 401 "Wrong setup code". The check
  ignores case, dashes and spaces and compares with `crypto.timingSafeEqual`
  (`utils/setupCode.js`, pure, unit-tested). It's checked after "registration
  is closed", so a closed install says only that. `authRateLimiter` already
  limits guesses per IP (see phase 2 for the real client IP).
  `GET /api/register/open` answers `{ open, needsCode }`.
- Unset `SETUP_CODE` (existing `.env` files, development, the e2e backend
  unless it sets one) keeps today's behaviour. `setup.sh` never changes an
  existing `.env`, so existing installs aren't affected. A note in the README
  says how to add one.
- Frontend (`Login.jsx`, `PasskeySetup.jsx`): with `needsCode`, a "Setup
  code" field as the first step, with the help text "Printed by setup.sh, and
  in the .env file as SETUP_CODE."
- Tests: unit tests for the comparison. The e2e backend sets a test code and
  `registerFirstUser` (`tests/support/passkey.js`) types it, so the setup
  project covers the field through the real page. `specs/api.spec.js`'s
  `register/open` expectation becomes `{ open: false, needsCode: true }`.

### Phase 2: the Tailscale container and proxy headers (half a day to a day)

- **Compose** (`docker-compose-localDb.yml`): a `tailscale` service in the
  profile `tailscale`, which `setup.sh` turns on by writing
  `COMPOSE_PROFILES=tailscale` to `.env`, so the novice's command doesn't
  change:
  - `tailscale/tailscale:<pinned version>`, `restart: unless-stopped`.
  - `TS_AUTHKEY`, `TS_HOSTNAME=budget`, `TS_STATE_DIR=/var/lib/tailscale` on
    a named volume (the key is used once; the saved state signs in from then
    on), userspace networking (the image's default, so no `NET_ADMIN` or
    `/dev/net/tun`, which also works on Docker Desktop for Mac and Windows).
  - `TS_SERVE_CONFIG` pointing to a committed `tailscale/serve.json`: HTTPS
    on 443, proxy `/` to `http://frontend:80`, Funnel on, with
    `${TS_CERT_DOMAIN}` filled in by the image.
- **`setup.sh`**: the question, the auth key and the tailnet name (it accepts
  `tail1234.ts.net` or a pasted full address). It then sets
  `CORS_ORIGIN=https://budget.<tailnet>` (the passkeys' host name) and
  `PUBLIC_URL` to the same value (so turning MCP on later needs only
  `MCP_ENABLED=1`), plus `TRUST_PROXY_HOPS=2` and `COMPOSE_PROFILES`. Without
  Tailscale it behaves as today, plus the setup code.
- **Real client IP and HTTPS behind two proxies.** Both are needed for the
  rate limits and for secure cookies.
  - nginx (`eb-frontend/nginx.conf`) sets `X-Forwarded-Proto $scheme`, which
    is always `http` behind another proxy. The backend then thinks it's on
    plain HTTP, so `secure: "auto"` never marks the session cookie Secure and
    the OAuth issuer would be `http://`. Fix: keep an incoming
    `X-Forwarded-Proto` (a `map` that falls back to `$scheme`).
  - The backend's `trust proxy` is 1 (nginx), so behind Tailscale every
    request's IP is the Tailscale container's, and the per-IP sign-in limit
    (100 per 15 minutes) becomes one limit shared by the whole internet.
    Fix: a `TRUST_PROXY_HOPS` variable (default 1) for `app.set("trust
    proxy", …)`, set to 2 by `setup.sh` in Tailscale mode, in the three
    compose files. It can't simply be 2 for everyone: on a plain install a
    client could then fake its IP with its own `X-Forwarded-For`.
  - Prod most likely has the same problem behind SWAG (it reaches nginx the
    same way). It goes in `KNOWN_ISSUES.md`. The nginx fix covers the
    protocol, and prod would need `TRUST_PROXY_HOPS=2` in its Portainer stack
    once confirmed.
- **Check on a real tailnet (you; I can't make a Tailscale account here):**
  Funnel is allowed for a new tailnet's own devices by default (the
  `funnel` node attribute in the default policy), Tailscale's proxy sends
  `X-Forwarded-For` and `X-Forwarded-Proto`, the event stream stays open
  (live updates in a second tab), and the 180-day key expiry.
- **README**: "Open it from anywhere (free, with Tailscale)", the six steps
  above, with what to do if the address doesn't open (the `tailscale`
  container's log, Funnel's first-time approval link). The current "Using it
  from other devices" section stays for people with their own reverse proxy.
- Tests: none in e2e (no Tailscale there), and `setup.sh` is bash, so I'll
  keep it short and run it by hand with both answers.

### Later: daily backups (own plan; not in the MVP)

- **Compose**: a `backup` service, on for every install (not a profile),
  from the same `mariadb:12.0.2` image (it has `mariadb-dump`, so nothing new
  is added). A short shell loop in a committed `scripts/backup-loop.sh`:
  wait for the database, then once a day run `mariadb-dump
  --single-transaction` into `budget-YYYY-MM-DD.sql.gz` (a temporary name,
  renamed when complete, so a cut-off dump never looks finished), and delete
  dumps older than `BACKUP_KEEP_DAYS` (default 30). The first dump runs at
  start.
- **Where:** a bind mount, `${BACKUP_DIR:-./backups}`, so the files are plain
  files the user can see and copy. The README suggests pointing
  `BACKUP_DIR` at a synced folder (OneDrive, Dropbox, iCloud), since a backup
  on the same disk doesn't survive a dead disk. `backups/` goes in
  `.gitignore` and `.dockerignore`.
- **Restore:** `scripts/restore.sh <file>` stops the backend, loads the dump
  into the database and starts it again. The README has a "Restore a backup"
  section, and a restore is tried end to end once.
- The password reaches `mariadb-dump` through the `MYSQL_PWD` environment
  variable, not the command line, so `ps` doesn't show it.

## What I could and couldn't check (first version)

- Lint, unit tests and the API tests: yes.
- This container has the Docker client but no running daemon. I'll try to
  start one for the full e2e suite and a real `docker compose up`. If I can't, you'll need to run the suite and a local install, and I'll
  say so in the report.
- Tailscale itself (the account, Funnel, the certificate, the phone): only
  you. Allow about 30 minutes for the first run through the README.

## Effort

About a day for the MVP (phases 1 and 2), one commit per phase. I'd do it myself in
this session rather than with subagents: the phases share `setup.sh`,
`.env.example`, the compose files and the README, so separate worktrees
would clash. Version bump: minor (2.28.0), since it's a new way to run the
app.

## Change after the first try (27 Nov 2026): two links instead of keys and JSON

Pasting the `funnel` policy line was the scary part for a new user ("I had
no idea what I was supposed to do"). Chosen over an API token (fully
automatic, but an admin token and our own code editing their policy) and
over keeping it manual:

- `scripts/tailscale.sh` (run by `setup.sh` on yes) starts the stack and
  prints Tailscale's sign-in link (no auth key; making the account happens
  there too), pauses for an optional tailnet rename, then runs
  `tailscale funnel --bg 80`, which prints Tailscale's own link to turn on
  Funnel and HTTPS. It reads the address from the machine (no tailnet name
  typed; `budget-1` handled) and writes it to `.env`.
- Tailscale's proxy only forwards to `127.0.0.1` (its serve docs), so the
  `http://frontend:80` of the first version would most likely not have
  worked: the tailscale service now shares the frontend's network
  (`network_mode: service:frontend`), and `tailscale/serve.json` is gone.
- Left by hand: Disable key expiry (one menu item; screenshot in the guide).
- Checked here with a fake `docker` (sign-in link replaced, rename pause,
  address written, address change warned). The sandbox can't reach
  Tailscale's servers, so the real links are the next test.

## First real run (27 Nov 2026): it worked

The user ran `./scripts/setup.sh` from a fresh clone on a new tailnet and
answered y. The build, Tailscale's sign-in link, the rename pause, Tailscale's
"Funnel is not enabled on your tailnet. To enable, visit: ..." link (one
approval turned on Funnel and HTTPS) and the address read from the machine
all went as the script expects; it ended with
`https://budget.<tailnet>.ts.net/ |-- proxy http://127.0.0.1:80`. So the
sidecar on the frontend's network works, and nobody had to open the policy
file or make an auth key.

## Next for the MVP: a step-by-step guide with screenshots

The user (27 Nov 2026): the instructions must be very clear, with screenshots
wherever the next click isn't obvious. As the first run on a real tailnet
goes, collect a screenshot per step (DNS: tailnet name, Rename tailnet,
Enable HTTPS; Access controls; Keys; Machines: Disable key expiry; the app
on a phone), crop each to the part that matters, remove the email and
tailnet name, and write a guide (`docs/user/`) linked from the README.
Already in the README: rename the tailnet before setup (a friendlier address
than `tail1234`; renaming later breaks the passkeys).

## Later

- **Prebuilt images (GHCR)**, so installing needs no `git`, no build and no
  `bash`: a compose file and an `.env` pasted into Docker Desktop or
  Portainer. To get there:
  - a workflow that builds and pushes both images on a tag (on GitHub's own
    runners; pushing to GHCR isn't blocked by the router);
  - the secrets made on first start instead of by `setup.sh` (the backend
    keeps a generated `SESSION_SECRET` and setup code in its volume, and logs
    the code while registration is open);
  - the MUI X key: it's baked in at build time, so prebuilt images would
    always show the watermark. Fine for most people; anyone with a key builds
    their own.
- **Cloudflare Tunnel** for people who buy a domain: a `cloudflared` sidecar
  in profile `cloudflare` with `TUNNEL_TOKEN`, and the hostname added in
  Cloudflare's dashboard. Same setup code and proxy settings. Quick tunnels
  (`trycloudflare.com`) can't be used: the address changes on every restart,
  and they don't carry Server-Sent Events.
- **Moving to a new address** (`ts.net` to their own domain): passkeys belong
  to the old host name. A Settings > Users reset link, made before the switch
  and opened on the new address, adds a passkey there. That needs a short
  README section, and a check that it works.

## What was built and checked (27 Nov 2026)

- Phase 1 as planned. The e2e setup project registers through the page with a
  wrong code, then the right one typed in lower case without dashes; the API
  tests pass.
- Phase 2 as planned, with `tailscale/tailscale:v1.104.7`. Checked here with
  the real nginx image, the backend and MariaDB, sending what Tailscale's
  proxy will send: the cookie is Secure with `X-Forwarded-Proto: https`, the
  sign-in limit counts each `X-Forwarded-For` address on its own, and
  `nginx -t` passes. `setup.sh` was run with yes, no and no terminal.
- Funnel needs, per Tailscale's docs: HTTPS certificates on (DNS page), and a
  `funnel` node attribute in the access policy, which a new tailnet doesn't
  have until Funnel is enabled. The README gives the policy line to paste.
- **Not checked (needs a real tailnet):** that Tailscale's proxy reaches
  `http://frontend:80` by name in userspace mode (fallback: put the frontend
  in the Tailscale container's network with `network_mode: service:tailscale`
  and proxy to `http://127.0.0.1:80`), that it sends `X-Forwarded-For` and
  `X-Forwarded-Proto`, that live updates stay open through Funnel, and the
  whole README path on a phone. A full `docker compose up --build` couldn't
  run here (the image builds can't reach Yarn's download host from this
  sandbox); the Dockerfiles didn't change.
