# Earning from the app, respectfully

**Status: plan; the licence is decided (AGPL-3.0, 2026-12-02), the rest waits for its open questions.**

The goal: share the app and be paid something for it, without gouging
anyone or locking features away. The one rule: **charge for what costs
money to run or saves the user work, never for permission to use what
was free.**

## The promise

Said once, in the README and here, and kept:

- The self-hosted app is free and complete, forever. Nothing that is free
  today becomes paid.
- Supporting the app unlocks nothing you need: a badge and a thank-you.
- The app never shows ads, sells data or earns from referrals (banks,
  cards, brokers). A budgeting app that earns from your money choices
  can't be trusted with them.
- You can always leave: a hosted budget exports to a file that restores
  into a self-hosted install.

## What other solo developers do, and how it's received

| Model | Examples | Reception | Here |
| ----- | -------- | --------- | ---- |
| Donations, tip jar | Firefly III, GitHub Sponsors, Ko-fi | Liked, but well under 1% give from a link alone; more when asked at a good moment | A link in the README costs nothing |
| Optional supporter licence, nothing locked | Immich | Positive once people understood nothing was locked; more pay than tip, since it feels like buying something | **Phase 2** |
| Sponsorware (sponsors get a feature first, everyone later) | Caleb Porzio's projects | Positive, since it all ends up free | Not now: needs a steady stream of features to time |
| Free to self-host, paid hosting | Plausible, Bitwarden, Obsidian (Sync) | The most respected: people pay for convenience and running costs | **Phase 3** |
| Open core (paid features) | Many | Mixed; anger when a free feature moves behind a paywall | No |
| One-time purchase | Sublime Text, 37signals' Once | Liked ("I own it") | Hard while the code is public |
| Subscription for the software itself | YNAB | Accepted while fair; YNAB's price rise for long-time users caused an outcry | Only for hosting, never for the self-hosted app |
| Ads, data, referrals | Mint, Credit Karma | Kills trust | Never |

What angers people, whatever the model: taking away what was free, big
price rises on existing users, changing the licence after people adopted
the app (Elastic and HashiCorp were forked over it), and nag screens.

## Phase 1: the licence and a README section (small)

**Decided 2026-12-02: AGPL-3.0** (`AGPL-3.0-only`): `LICENSE` at the root,
the `license` field of `eb-backend` and `eb-frontend`, and a "Licence"
section at the end of the README. Before that the repository had no
`LICENSE` file (legally "all rights reserved") and `eb-backend` said MIT, a
leftover default. The comparison that led to it:

| Licence | What it allows | Fits a hosted plan? |
| ------- | -------------- | ------------------- |
| **AGPL-3.0** (recommended) | Anyone may use, change and self-host it; anyone who runs a changed copy for others must publish their changes | Yes: a competitor can host it, but can't close it, and you can still sell hosting |
| MIT | Anything, including a closed hosted copy | Weaker: anyone can sell your app as a service (PikaPods does this for Actual Budget, and shares revenue by choice) |
| Fair Source (FSL), becomes Apache/MIT after 2 years | Use and self-host, but no competing service for 2 years | Strongest protection; open-source purists object to it |

Also: if others contribute code, AGPL means their parts stay AGPL. To keep
the right to relicense or sell exceptions later, contributions need a
contributor licence agreement (CLA). Decide this before accepting the
first pull request.

Still to do: a "Supporting the app" section in the README (the promise
above, GitHub Sponsors or Ko-fi).

## Phase 2: a supporter licence and one yearly ask (1 to 2 days)

**Buying:** sold through a merchant of record (Lemon Squeezy or Paddle),
which charges and remits sales tax (GST/HST, US states, VAT) for every
sale, so you don't register for tax in every place a buyer lives. Stripe
alone is cheaper per sale but leaves the tax to you. One-time (a
lifetime licence for the household) is the friendliest; a small yearly
one earns more. Open question.

**The key, no phoning home:** a licence key is a small JSON payload
(`{ name, kind, issued }`) signed with an Ed25519 key that only you hold.
The backend checks the signature with the public key in its code
(`node:crypto` has Ed25519, so no new dependency) and stores the key in
`appSettings`, for the whole install. No server of yours is asked, so it
works offline and keeps working if you stop selling. A small script of
yours signs a key when the merchant's webhook (or you, by hand) says
someone paid; the key is emailed to them. Anyone could share a key; that's
fine, since it unlocks nothing that matters.

**What it shows:** Settings > Display gets a "Support the app" section: a
field for the key, then "Thank you, <name>" and a supporter badge in the
top bar's version (or an extra colour swatch). Nothing else changes.

**The ask:** at most once a year per install, never blocking, never while
a key is entered, never on the hosted plan. The natural moment is just
after an update installed (the update notice already shows then): "Updated
to 2.40. If the app helps your household, you can support it." with
Support and Not now. `appSettings.supportAskedAt` remembers it for the
install, so every member isn't asked.

## Phase 3: a hosted plan

**Who it's for:** households who want the app but won't run Docker. They
pay monthly or yearly for the server, backups, updates and (optionally)
the assistant's model costs.

### At home or in the cloud

**At home** (TrueNAS, SWAG, Portainer, as prod runs today) is fine for a
**free beta with a few friends and family**: a stack per household in
Portainer, a subdomain each in SWAG. It isn't fine for paying strangers:

- Most residential internet plans forbid running servers for business.
- Uptime is the house's: power cuts, ISP outages, the router's IP block
  (prod was unreachable from outside on 2026-11-30 for a while), and
  banIP's Canada and US allowlist blocks a customer travelling elsewhere.
- Other households' financial data sits on your home network, beside your
  family's devices.

**In the cloud,** for paying households. Keep it boring: one virtual
server running Docker, the same images and compose file as self-hosting.

| Provider | Canadian region | Rough cost for 8 GB | Notes |
| -------- | --------------- | ------------------- | ----- |
| AWS Lightsail | Montreal (`ca-central-1`) | about $40 USD/month | Fixed price, simple; the easiest AWS start; snapshots built in |
| AWS EC2 (`t4g`, ARM) + RDS for MariaDB | Montreal | more, plus RDS from about $15/month | Managed database backups; more to learn; the images are already built for arm64 |
| AWS ECS Fargate | Montreal | about $9/month **per container** | Pricey per household (two or three containers each); no |
| DigitalOcean | Toronto | about $48 USD/month | Simple, good docs |
| OVHcloud | Beauharnois, Quebec | cheaper | Cheapest with a Canadian region |
| Hetzner | none (US: Virginia, Oregon) | cheapest | Fine if Canadian data residency doesn't matter |

"Your data stays in Canada" is a real selling point for Canadian
households (and simpler for PIPEDA), so prefer a Canadian region.
Recommendation: start on **Lightsail in Montreal** (or DigitalOcean
Toronto), move to EC2 or a bigger server when it fills up. Prices are
rough; check before deciding.

### The shape: a stack per household

The app is one household per install, and making it hold many households
(every query scoped by household) would be a big rework. Instead, run a
stack per household, with no code change:

- **One MariaDB server** with a database and its own user per household
  (not a MariaDB per household, which wastes memory).
- **Per household:** the backend and frontend containers, a Compose
  project named after it (`budget-<slug>`), its own `.env` (secrets,
  `MYSQL_DATABASE`, `CORS_ORIGIN` and `PUBLIC_URL` of its subdomain).
- **One reverse proxy** (Caddy or Traefik) with a wildcard certificate for
  `*.<your domain>`, sending `<slug>.<your domain>` to that household's
  frontend. Passkeys work per subdomain (`WEBAUTHN_RP_ID` defaults to it).
- **Backups:** `backup.sh` per household, copied off the server every
  night (S3, Backblaze B2), encrypted. Device backups already give each
  household its own copies too.
- **Updates:** you roll them out, dev first (the stage server of the
  compose-files plan), then the households.

**Size:** an estimate to check with `docker stats` on prod: a backend
about 150 to 250 MB, the frontend's nginx about 10 MB, plus a share of the
MariaDB. An 8 GB server might hold 20 to 30 quiet households. Later, one
nginx could serve the static app for everyone and only route `/api` per
household.

### Signing up, paying, leaving

- **Sign-up:** a small page of its own (not in the app): the merchant of
  record's checkout, whose webhook runs a provisioning script: create the
  database and user, write the `.env` (as `setup.sh` does), `compose up`,
  then email the household its `https://<slug>.<domain>/#setup=<code>`
  link. The setup code already stops a stranger registering first.
- **Leaving:** Download (device backups) gives a file that restores into a
  self-hosted install or another hosted one. Say so on the sign-up page.
- **Cancelling:** a final backup emailed (or downloadable for 30 days),
  then the stack and database deleted.

### The assistant on the hosted plan

Each household can add its own provider key in Settings > Assistant, as
today. Including model costs in the price needs a **monthly spending cap
per household** (not built: the usage is counted per reply already, in
`usage.js`, but nothing stops a household at a limit). Until it exists,
the hosted plan is "bring your own key".

### What running it for others takes

- A privacy policy and terms of service, and a support email you answer.
- PIPEDA: protect the data, report a breach to the Privacy Commissioner
  and the people affected, delete it when asked.
- Security: MFA on the cloud account, encrypted disks and backups, OS
  updates, an uptime monitor that alerts you.
- Business: a sole proprietorship is enough to start; GST/HST registration
  once sales pass $30,000 in four quarters (a merchant of record collects
  the tax on its own sales).

### Pricing, roughly

With a server at about $40 to $50 a month holding 20 or more households,
$4 to $6 CAD a month (or $45 to $60 a year) per household covers the
server, backups and your time, and stays well under YNAB. Open question.

## MUI X licence

The app needs MUI X Premium, which is licensed per developer. The README
says the prebuilt images can't hold a key, so self-hosted installs show
the watermark. Before charging anything, ask MUI:

- Is the hosted plan (images you build with your key, served to paying
  households) within the licence? It looks like an ordinary deployed app.
- Could the public prebuilt images carry your key (it ends up readable in
  the JavaScript), or must every self-hosted install show the watermark
  or bring its own key?

## Open questions

1. A CLA for contributions (the licence is AGPL-3.0)?
2. Supporter licence: one-time or yearly, and the price? Badge only, or an
   extra colour swatch too?
3. Merchant of record (Lemon Squeezy or Paddle, recommended) or Stripe?
4. Hosted: a free beta at home first? Which cloud provider? The price, and
   is the assistant included (needs the spending cap)?
5. MUI's answers (above).
