# Envelope Budget

A self-hosted envelope budget. When you're paid, the money is split into
envelopes (rent, groceries, savings...), and every purchase comes out of
one, so you always know what's left to spend. It also tracks your net worth
and has an optional AI assistant that can answer questions about your budget
and make changes for you to approve.

![The Dashboard: this month's envelopes, their budgets and balances](docs/user/images/dashboard.png)

**[How to use it →](docs/user/guide.md)**

## Quick start

You need [Docker](https://docs.docker.com/get-docker/) with Compose, and a
browser that supports passkeys (any current Chrome, Edge, Safari or Firefox).

```bash
git clone https://github.com/KristianMarshall/ReactEnvelopeBudget.git envelope-budget
cd envelope-budget
./scripts/setup.sh
docker compose -f docker-compose-localDb.yml up -d --build
```

The first build takes a few minutes. Then open <http://localhost:3000> and
register: the first visit creates your account with a passkey (your
fingerprint, face or device PIN; there is no password). It asks for the
setup code `setup.sh` printed (also in `.env` as `SETUP_CODE`), so nobody
else can register first if the address is public. An install holds one
household's budget: registration closes after that, and you invite the others
with a link from Settings > Users.

Next: [first steps in the guide](docs/user/guide.md#first-steps).

Want it on your phone, from anywhere, for free? Set it up with
[Tailscale](#open-it-from-anywhere-free-with-tailscale) before registering.

---

## More setup

### Try it with demo data

On a new install, before adding anything yourself, fill it with a year of
made-up but realistic data:

```bash
docker compose -f docker-compose-localDb.yml exec backend node scripts/demoData.js
```

It refuses a budget that already has transactions. To start over, remove
everything, data included:

```bash
docker compose -f docker-compose-localDb.yml down -v
```

### Using it from other devices

Passkeys only work on `http://localhost` or over HTTPS, so opening
`http://192.168.x.x:3000` from your phone won't let you sign in. The easiest
way is the next section: a free HTTPS address from Tailscale. Or, if you run
your own reverse proxy with a certificate
([Caddy](https://caddyserver.com/), SWAG, Traefik, ...), forward it to
port 3000 and set the address in `.env` **before you register** (a passkey
belongs to the host name it was made on):

```bash
CORS_ORIGIN=https://budget.example.com
# The proxy forwards to the app's own nginx: two proxies in front of the app
TRUST_PROXY_HOPS=2
```

Then `docker compose -f docker-compose-localDb.yml up -d` again.

### Open it from anywhere (free, with Tailscale)

[Tailscale Funnel](https://tailscale.com/kb/1223/funnel) gives your budget a
public HTTPS address, `https://budget.<your-tailnet>.ts.net`, that works on
any phone or computer with nothing installed on them: bookmark it, or add it
to your phone's home screen. Nothing changes on your router, and Tailscale
only passes the encrypted traffic through, so it can't read your budget. The
computer running Docker has to stay on.

Do this on a fresh install, before registering (passkeys belong to the
address they were made on):

1. Make a free account at <https://login.tailscale.com/start>.
2. In the admin console:
   - **DNS**: your tailnet's name is at the top (like `tail1234.ts.net`), and
     it's part of your budget's address. For a friendlier one, choose
     **Rename tailnet…** and pick one of the names it offers (like
     `cat-crocodile.ts.net`). Do it now: renaming later changes the address,
     and passkeys only work on the address they were made on.
   - **DNS**, at the bottom: **HTTPS Certificates > Enable HTTPS…**, if it
     isn't on yet.
   - **Access controls**: Funnel must be allowed. If the policy has no
     `nodeAttrs` entry with `"funnel"`, add this inside the outer `{ }` and
     save:

     ```json
     "nodeAttrs": [{ "target": ["autogroup:member"], "attr": ["funnel"] }],
     ```

   - **Settings > Keys > Generate auth key**: the defaults are fine; copy it.
3. Run `./scripts/setup.sh`, answer **y** to Tailscale, and paste the key and
   the tailnet name. (Already have a `.env`? Move it away first, or add the
   lines `setup.sh` would add: see the end of `.env.example`.)
4. `docker compose -f docker-compose-localDb.yml up -d --build`
5. Open the address `setup.sh` printed and register with the setup code. The
   first visit can take a minute while the certificate is made.
6. In the admin console's **Machines**, open `budget`, and in its menu choose
   **Disable key expiry**. Otherwise the address stops working after 180
   days.

If the address doesn't open, look at the Tailscale container's log:

```bash
docker compose -f docker-compose-localDb.yml logs tailscale
```

If your tailnet already had a machine called `budget`, the new one is
`budget-1`: set `CORS_ORIGIN` and `PUBLIC_URL` in `.env` to that address and
run the `up -d` command again.

### The budget assistant

Off until you give it a model. In the app, go to Settings > Assistant and
add a provider: Anthropic (Claude), OpenAI, or anything with an
OpenAI-compatible API, such as a local [Ollama](https://ollama.com/)
(`http://host.docker.internal:11434/v1`). Its API key is stored encrypted
with `ASSISTANT_SECRET_KEY`, which `setup.sh` put in `.env`; keep that value,
or you'll need to enter the keys again. A model can also be set in `.env`
instead (see `.env.example`).

With a model connected, "Set up my budget" in the assistant does the first
steps for you from a bank statement (a photo or a CSV file).

### Connecting an AI agent (MCP)

The app can also be an MCP server, so an agent such as Claude Code can read
and change your budget after you approve it in the browser. It needs the
HTTPS address from above. In `.env`:

```bash
MCP_ENABLED=1
PUBLIC_URL=https://budget.example.com
```

Then, in Claude Code: `claude mcp add --transport http budget https://budget.example.com/mcp`.
Your reverse proxy must also forward `/mcp`, `/oauth` and
`/.well-known/oauth-*` to port 3000 (the app's own nginx passes them on).

### The watermark on tables and charts

The tables, date pickers and charts are [MUI X Premium](https://mui.com/x/),
which shows a watermark without a license key. With a key of your own, add
it to `.env` and rebuild (`up -d --build`):

```bash
VITE_MUI_LICENSE_KEY=...
```

The key ends up in the app's JavaScript, readable by anyone who can open
the app.

### Updating

```bash
git pull
docker compose -f docker-compose-localDb.yml up -d --build
```

Database changes are applied when the backend starts. Back up first.

### Backups

The data is in the `mysql_data` Docker volume. A dump you can restore
anywhere:

```bash
docker compose -f docker-compose-localDb.yml exec mysql sh -c 'mariadb-dump -uroot -p"$MARIADB_ROOT_PASSWORD" --routines envelopebudget' > backup.sql
```

Restore it into a fresh install with
`docker compose -f docker-compose-localDb.yml exec -T mysql sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" envelopebudget' < backup.sql`.

## Development

Running the backend and frontend without Docker, the tests, and how the code
is organized: [AGENTS.md](AGENTS.md). The `.env.example` files in
`eb-backend/` and `eb-frontend/` list their settings.
