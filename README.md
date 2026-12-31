# Open Envelopes

A self-hosted envelope budget. When you're paid, the money is split into
envelopes (rent, groceries, savings...), and every purchase comes out of
one, so you always know what's left to spend. It also tracks your net worth
and has an optional AI assistant that can answer questions about your budget
and make changes for you to approve.

**Your data stays yours.** It runs on your own computer, and your budget
lives there: no account with us, no ads, no tracking, nothing to sell to
anyone. It only talks to others for the extras you turn on: the AI
assistant sends your questions, and the parts of the budget it needs to
answer them, to the AI provider you choose (or to none, with a model on your
own computer through Ollama); the Portfolio looks up prices on Yahoo Finance
by stock symbol; and Tailscale, if you use it for a web address, passes your
encrypted connection along without being able to read it. Once an hour it
also asks GitHub whether a newer version is out. Nothing about you or your
budget is sent, and you can turn the check off in Settings > Display and updates.

![The Dashboard: this month's envelopes, their budgets and balances](docs/user/images/dashboard.png)

**[How to use it →](docs/user/guide.md)**

## Quick start

You need Docker and a browser that supports passkeys (any current Chrome,
Edge, Safari or Firefox). Nothing else.

**Installing Docker** (the links are Docker's own instructions):

- **Windows and Mac:** [Docker Desktop](https://www.docker.com/products/docker-desktop/)
  (on a Mac, pick Apple Silicon or Intel). On Windows it sets up WSL 2, which
  Docker runs on, by itself and may ask you to restart; you never need to use
  WSL yourself. Docker Desktop is free for personal use.
- **Linux:** [Docker Engine](https://docs.docker.com/engine/install/) from
  Docker's own packages (or its one-line script, `curl -fsSL https://get.docker.com | sh`),
  then `sudo usermod -aG docker $USER` and sign out and in again. Avoid the
  Ubuntu snap: it limits which folders Docker can use.

Start Docker Desktop and wait until it shows **Engine running** before the
next step.

Open a terminal, either one:

- **In Docker Desktop:** click **Terminal** at the bottom right (the first
  time, click **Enable**).
- **Your system's own:** on Windows, **PowerShell** (search for it in the
  Start menu); on a Mac, **Terminal**.

Make a folder for the budget and run the setup in it:

```bash
mkdir envelope-budget
cd envelope-budget
docker run --rm -it -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}:/budget" ghcr.io/kristianmarshall/envelope-budget-setup
```

It downloads the budget, asks whether you'd like a free web address that
works on your phone from anywhere (Tailscale, see
[below](#open-it-from-anywhere-free-with-tailscale)), starts it, and prints
its address and a setup code. Open the address and register: the first visit
creates your account with a passkey (your fingerprint, face or device PIN;
there is no password) and asks for the setup code, so nobody else can
register first if the address is public. The code is also in the folder's
`.env` file as `SETUP_CODE`. An install holds one household's budget:
registration closes after that, and you invite the others with a link from
Settings > Users and passkeys.

To update it later, run the same `docker run` command in the same folder.

Next: [first steps in the guide](docs/user/guide.md#first-steps).

**Keep it running.** The budget is only there while this computer is on and
awake, with Docker running. In Docker Desktop's settings, turn on **Start
Docker Desktop when you sign in to your computer**; the budget then starts
with it. On a laptop or desktop that sleeps, set it to stay awake while
plugged in (Windows: Settings > System > Power > **Make my device sleep
after**: Never; Mac: System Settings > Energy > **Prevent automatic sleeping
when the display is off**).

### Or build it from the source

The prebuilt images show MUI's watermark on the tables and charts. If you
have an [MUI X license key](#the-watermark-on-tables-and-charts), or want to change the code,
build it yourself (on Windows, type these in **Git Bash**, which comes with
[Git for Windows](https://git-scm.com/downloads/win)):

```bash
git clone --branch release https://github.com/KristianMarshall/open-envelopes.git envelope-budget
cd envelope-budget
./scripts/setup.sh
```

`release` is the released version; `dev`, which GitHub shows first, is still being
worked on. The first build takes a few minutes. To update: `git pull`, then
`./scripts/setup.sh` again.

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
`http://192.168.x.x:3880` from your phone won't let you sign in. The easiest
way is the next section: a free HTTPS address from Tailscale. Or, if you run
your own reverse proxy with a certificate
([Caddy](https://caddyserver.com/), SWAG, Traefik, ...), forward it to
the budget's port (`VITE_APP_PORT` in `.env`: 3880, or 3000 for an install
made before v2.28.1) and set the address in `.env` **before you register** (a passkey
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

1. Run the setup ([Quick start](#quick-start)) and answer **y** when it asks
   about a web address. It starts the budget, then walks you through
   Tailscale:
   - **A sign-in link.** Open it, and sign in to Tailscale or make a free
     account there (Google, Microsoft, GitHub or Apple). That adds this
     computer to your Tailscale as `budget`.
   - **A pause to rename your tailnet** (optional, but nicer). Your address
     is `https://budget.<your-tailnet>.ts.net`, and a new tailnet's name is
     random, like `tail1a2b3c`. In the [admin console's DNS page](https://login.tailscale.com/admin/dns),
     **Rename tailnet…** offers friendlier ones (like `cat-crocodile`). Do it
     now: renaming later changes the address, and passkeys only work on the
     address they were made on. Then press Enter.
   - **A link to turn on Funnel**, if your tailnet doesn't have it yet. Open
     it and approve: Tailscale turns on Funnel and HTTPS for you.
   - **Disable key expiry.** Tailscale signs a computer out after 180 days
     unless you turn that off, and the address then stops working. In the
     [admin console's Machines page](https://login.tailscale.com/admin/machines),
     open `budget`, and in its **…** menu choose **Disable key expiry**. The
     setup waits until it sees you've done it (Enter skips).

   It ends with a link that opens the registration with the setup code
   filled in.
2. Open that link and register. The first visit can take a minute while the
   certificate is made. Bookmark it on your phone, or add it to the home
   screen.

**Named `budget-1` (or `-2`)?** Tailscale adds a number when your tailnet
already has a machine called `budget`, from an earlier install, say. For the
plain name, before you register: in the Machines page, remove the old
machine, then open the new one and choose **Edit machine name** (turn off
the automatic name) and call it `budget`. Then run the Tailscale steps again
(below) to update the address.

Already set up without Tailscale, or renamed the tailnet afterwards? Run
the Tailscale steps on their own: the Quick start's `docker run` command
with ` tailscale` added at the end, or `./scripts/tailscale.sh` in a Git
checkout. They update the address.

If the address doesn't open, look at the Tailscale container's log:

```bash
docker compose -f docker-compose-localDb.yml logs tailscale
```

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
`/.well-known/oauth-*` to that port (the app's own nginx passes them on).

### The watermark on tables and charts

The tables, date pickers and charts are [MUI X Premium](https://mui.com/x/),
which shows a watermark without a license key. With a key of your own, use
the [build from the source](#or-build-it-from-the-source) (the prebuilt
images can't hold your key), add it to `.env` and run `./scripts/setup.sh`
again:

```bash
VITE_MUI_LICENSE_KEY=...
```

The key ends up in the app's JavaScript, readable by anyone who can open
the app.

### Updating

When a newer version is out, the version number in the sidebar
(for example **v2.28.0**) gets an orange dot. Click it to see which
version is new. On a phone the menu button gets the dot too: open the menu
to find the version.

To update, run the Quick start's `docker run` command again, in the same
folder. It downloads the new version and restarts the budget. Your data and
your settings (the `.env` file) stay as they are.

If you built it from the source:

```bash
git pull
./scripts/setup.sh
```

If you cloned `master` (the instructions before v2.57.43), run
`git switch release` once first: new versions now come out there.

An update can change how the budget stores its data, and those changes are
made when it starts. So the update first makes a backup, and if the new
version doesn't start within 10 minutes, it goes back to the version you
had and its data by itself (`update.log` in the budget's folder says what
happened). Built from the source, it makes the backup but doesn't go back:
use `git checkout` and "Restore a backup".

#### Automatic updates

The setup asks whether new versions should install themselves. If you say
yes, a small `updater` container checks every 30 seconds, and when a newer
version is out it installs it between 2 and 5 a.m. (in the time zone of
your browser), the same way as above, backup and going back included. A
version that had to be undone isn't tried again; the next one is.
**Settings > Display and updates** has the switch and says what the last update did. With
the updater running, **Update now** there (or in the box the version in the
sidebar opens) installs a new version at once instead, even with the
nightly installs off; the budget is unavailable for a few minutes. After an
update, the app shows "A new version of the app is ready" until you choose
**Reload**. To
turn them on after saying no, add `autoupdate` to the Quick start's command.
They're for the Docker-only install; built from the source, you update
with `git pull`.

The updater can restart the budget's containers, so it has Docker's
control socket, which is the same as full control of the computer. It has
no network and no port, and it only runs this budget's own published
images.

To check for updates, the budget asks GitHub every hour which versions are
published. Nothing about you or your budget is sent. You can turn this off
in **Settings > Display and updates**, under "Check for updates". The setting is saved
for everyone who uses this budget.

### Backups

The budget backs itself up once a day, into the `backups` folder next to
`.env`: one file per backup, such as `budget-2026-11-27-0302.sql.gz`. It
keeps every backup of the last week, then one a week for a month and one a
month for a year, plus the ones made before each update (for 90 days).
**Settings > Backups** shows when the last one was made, and warns you if it
failed.

The folder is on the same disk as the budget, so copy it somewhere else from
time to time, or have it backed up with the rest of your files. To keep the
backups in another folder, such as one OneDrive, Dropbox or iCloud syncs,
add its full path to `.env` and run the setup command again:

```bash
BACKUP_DIR=/Users/you/Dropbox/budget-backups
```

(On Windows with the Docker-only install this needs Docker's own form of
the path, which isn't worked out yet: keep the default folder and copy it.)

Sync only the backups, not the budget's folder: `.env` holds its secrets. A
backup holds your whole budget, so keep it as private as the budget itself.
Sign-ins aren't in it, so after a restore everyone signs in again (passkeys
keep working).

**Settings > Backups** keeps copies off the server for you: once the
household sets a passphrase there (write it down: without it those copies
can't be put back), every phone and computer that opens the app keeps
encrypted copies of the newest backups (a budget's backup is about 1 MB), and
any backup can be downloaded, encrypted the same way. To turn a downloaded file
back into a plain backup, in a copy of this repository: `cd eb-backend`, then
`node scripts/decryptBackup.js budget-2026-11-27-0302.sql.gz.enc`.

#### Restore a backup

The easiest way is in the app: **Settings > Backups** restores one of the
server's backups, a copy kept on your phone or computer, or a downloaded
file, with the household's passphrase. A new install's first screen has
**Restore a backup instead**, for when the old server is gone. If the new
server has another address, passkeys made at the old one don't work there:
after the restore, choose **I'm at a new address** and make a new one. If you
can't (it works for an hour, in the tab that restored), run
`docker compose exec backend node scripts/resetLink.js "<your name>"` in
the budget's folder for a one-time link that does the same.

From the command line, this replaces everything in the budget with a backup
(the budget as it is now is backed up first). In the budget's folder, add `restore` and the
file's name to the Quick start's command:

```bash
docker run --rm -it -v /var/run/docker.sock:/var/run/docker.sock -v "${PWD}:/budget" ghcr.io/kristianmarshall/envelope-budget-setup restore budget-2026-11-27-0302.sql.gz
```

With `restore` alone it lists the backups. Built from the source:
`./scripts/restore.sh budget-2026-11-27-0302.sql.gz`.

**After the last person deleted their account,** the budget is gone and nobody
can register until you change `SETUP_CODE` in `.env` and start the containers
again (`docker compose up -d`). Its backups are in the backups folder under
`deleted-<time>` for 30 days, then deleted. To bring the budget back, move one
of those files up into the backups folder and restore it as above.

A backup is an ordinary SQL file (compressed with gzip), so it also takes
your data to any other MariaDB or MySQL database.

### Troubleshooting

| What you see | What to do |
| --- | --- |
| `docker` is not recognized, or command not found | Docker isn't installed, or the terminal was opened before it was: open a new one. |
| `Cannot connect to the Docker daemon`, or `error during connect` (Windows) | Start Docker Desktop and wait for **Engine running**. |
| `permission denied while trying to connect to the Docker daemon socket` (Linux) | Add yourself to the `docker` group (above), then sign out and in again. |
| Docker Desktop says virtualization or WSL is missing (Windows) | Follow its prompt; Docker's [troubleshooting page](https://docs.docker.com/desktop/troubleshoot-and-support/troubleshoot/topics/) covers turning virtualization on. |
| `port is already allocated` | Another program (an older install?) uses the budget's port. Stop it, or change `VITE_APP_PORT` in `.env` (the error message suggests a number) and run the setup again. A new install checks the port first and asks for another. |
| The Tailscale address doesn't open yet | The first time, Tailscale's public address can take up to 10 minutes to work. Still not? Look at `docker compose -f docker-compose-localDb.yml logs tailscale` in the budget's folder. |
| Registering fails with a passkey error on `http://192.168...` | Passkeys only work on `localhost` or HTTPS. Use the Tailscale address (or `localhost` on the computer itself). |
| `Wrong setup code` | Use the link the setup printed, or the code in the folder's `.env` file (`SETUP_CODE`). |
| It asks you to sign in, not to register, on a new install | Someone registered first. If it wasn't you, start over: `docker compose -f docker-compose-localDb.yml down -v` in the budget's folder (this deletes the budget), then run the setup again. |
| The budget stopped opening after a while | The computer is asleep or off, Docker Desktop isn't running, or Tailscale signed it out because key expiry is on (see "Disable key expiry" in "Open it from anywhere"). `docker compose -f docker-compose-localDb.yml ps` in the budget's folder shows which part isn't working: `unhealthy` beside `tailscale` means it's signed out. |
| The setup or an update stops with `dependency failed to start: ... is unhealthy` | That part of the budget didn't start. `docker compose -f docker-compose-localDb.yml logs backend` (or `mysql`) in the budget's folder says why. An automatic update goes back to the version before by itself. |

## Development

Running the backend and frontend without Docker, the tests, and how the code
is organized: [AGENTS.md](AGENTS.md). The `.env.example` files in
`eb-backend/` and `eb-frontend/` list their settings.

## Supporting the app

The app is free and complete, and it stays that way:

- **Nothing that is free today becomes paid.** The self-hosted app has every
  feature, with nothing locked.
- **Supporting it will never unlock something you need.** At most you get a
  badge and a thank-you.
- **No ads, no selling data, no referral fees** from banks, cards or brokers.
  A budgeting app that earns from your money choices can't be trusted with
  them.

There's no way to pay for it yet. When there is, it will be optional, and
this section will link to it. Until then, what helps most is telling someone
who might like it, starring the repository, and
[reporting what doesn't work](#bug-reports-and-ideas).

## Bug reports and ideas

Both are welcome: [open an issue](https://github.com/KristianMarshall/open-envelopes/issues).
For a bug, say what you did, what happened, and the version (in the sidebar,
for example **v2.28.0**). Issues are public, so hide your real names and
amounts in screenshots.

**Pull requests aren't accepted for now.** One person holds the copyright to
all of the code, which keeps its licensing simple, and taking in other
people's code needs a contributor agreement that isn't set up yet. If you'd
like to change something, open an issue about it. You're also free to change
your own copy under the licence below.

## Licence

The app is free software under the [GNU Affero General Public License,
version 3](LICENSE) (AGPL-3.0): you may use it, change it and run it for
yourself or others. If you run a changed copy for other people over a
network, you must offer them its source code under the same licence.

The phone app in [`store-app/`](store-app/) is separate, under the
[MIT licence](store-app/LICENSE).
