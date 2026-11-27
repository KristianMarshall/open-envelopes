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
`http://192.168.x.x:3000` from your phone won't let you sign in. To use it
from other devices, put it behind a reverse proxy with a certificate
([Caddy](https://caddyserver.com/), SWAG, Traefik, ...) that forwards to
port 3000, and set the address in `.env` **before you register** (a passkey
belongs to the host name it was made on):

```bash
CORS_ORIGIN=https://budget.example.com
```

Then `docker compose -f docker-compose-localDb.yml up -d` again.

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
