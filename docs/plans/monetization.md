# Earning from the app, respectfully

**Status: plan. Decided: the licence (AGPL-3.0, 2026-12-02); no outside pull requests for now, the supporter price, the hosted plans and their privacy wording, Stripe Managed Payments, and being honest about what the operator can see (2026-12-04). Supporter tiers, roadmap votes at $5 each (subscribers 1 a month), and OVHcloud in Quebec for hosting. Open: MUI's review of public prebuilt images under AGPL (MUI answered the rest on 2026-12-07: no discount; hosting is fine with one Single App licence); the images stay public meanwhile (2026-12-24). Phase 1 is done; phases 2 and 3 aren't built, apart from the free beta at home.**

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
contributor licence agreement (CLA).

**Decided 2026-12-04: no outside pull requests for now.** The README says
so (bug reports and ideas welcome). When someone wants to contribute, turn
on the free CLA Assistant bot first, so their code can be relicensed with
the rest. A DCO sign-off alone wouldn't allow that.

The README has both since 2.49.1: "Supporting the app" (the promise above) and
"Bug reports and ideas" (pull requests not accepted yet). Still to do: a link
to pay, once there is one.

## Phase 2: a supporter licence and one yearly ask (1 to 2 days)

**Price, decided 2026-12-04:** one-time, a lifetime licence for the
household, pay what you want from **$25 CAD**.

**Buying:** sold through a merchant of record, which charges and remits
sales tax for every sale (EU and UK VAT is owed from the first sale to a
buyer there; Canada's GST/HST from $30,000 a year; US states from about
$100,000), so you never register for tax abroad. Stripe alone is cheaper
per sale but leaves the tax to you. **Decided 2026-12-04: Stripe Managed
Payments** (see "Payment provider" below).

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
top bar's version. Nothing else changes.

**Tiers, decided 2026-12-04** (all free to run: the amount paid picks the
tier, the key carries it as `kind`, and the votes it came with):

| Paid (one-time, CAD) | Tier | What it gives |
| -------------------- | ---- | ------------- |
| $25 to $49 | Supporter | The badge, a vote per $5 (5 to 9) |
| $50 to $99 | Patron | The badge, extra accent swatches, a vote per $5 (10 to 19) |
| $100 and up | Champion | All of that, a vote per $5, and their name in the README's thanks (if they want) |

**Roadmap votes, decided 2026-12-04: $5 a vote.** One rule for everyone:
every $5 of support is a vote.

- **Spent once:** a vote is a credit, used on one feature in one round;
  unused votes carry over to later rounds.
- **Buying:** the $25 licence is the way in (its votes come with it, a
  vote per $5 paid). After that, supporters and subscribers can buy more
  votes at $5 each. Not before: the badge stays a $25 thing, and a $5
  sale loses about 12% to fees (about 62¢) against 8% on $25.
- **Subscribers:** a vote for each month paid, on Basic and Plus alike
  (Plus's extra $5 pays for the assistant's model costs, not support).
  Beta households at home get none; they tell you directly.
- **No cap** per household on a feature. If someone buys their way to
  deciding the roadmap, revisit it (a cap per feature per round, say 5).
  Publish each round's tally.
- **Counting:** on the app's own website, not GitHub (most households
  don't know it): accounts by email, a ledger of votes bought, earned and
  spent, rounds and a published tally. See [website.md](website.md).
  A shared key can't make votes: they belong to the buyer's account.
- Votes steer what's built next; they don't commit to building anything
  that doesn't fit the app, and nothing built is ever locked to
  supporters or subscribers.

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
**Decided 2026-12-04: OVHcloud in Beauharnois, Quebec** (good and cheap,
data stays in Canada), a VPS with about 8 GB; Lightsail Montreal is the
fallback if OVH's support or uptime disappoints. Prices are rough; check
before signing up, after the free beta at home.

### The shape: a stack per household

The app is one household per install, and making it hold many households
(every query scoped by household) would be a big rework. Instead, run a
stack per household, with no code change:

- **One MariaDB server** for the households (not the one our own dev and prod
  use, decided 2026-12-21) with a database and its own user per household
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
the hosted plan is "bring your own key". The free family beta is the
exception (decided 2026-12-24): those households use the assistant on
Kristian's key, with no limit.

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
$4 to $6 CAD a month per household covers the server, backups and your
time, and stays well under YNAB.

**Decided 2026-12-04:** a free beta at home for friends and family first,
then two plans in the cloud, switchable at any time. Prices agreed
2026-12-27, to be settled with the beta families by the end of February 2027:

- **Basic, $10 CAD (US$7) a month or $100 (US$70) a year:** the whole app, no assistant (a
  household can still add its own provider key).
- **Plus, $15 CAD (US$10.50) a month or $150 (US$105) a year:** the assistant on your key, behind a
  monthly spending cap per household (to be built). The price holds with a
  small model such as GPT-6 Luna on Azure, the one the dev site uses; a
  larger default model costs ten times as much or more, so check the price
  again before switching.
- **An early price** for the first 50 households: $7 (US$5) a month for Basic
  and $12 (US$8.50) for Plus, kept for as long as they stay subscribed. No
  yearly early price. This way nobody's price ever has to go up.

### Payment provider

**Decided 2026-12-04: Stripe Managed Payments**: the difference in fees is
small, and Stripe is the most used and documented. Paddle is the fallback.
How they compared:

**Lemon Squeezy is out:** Stripe, which bought it in 2024, announced on
2026-11-16 that it closed to new sellers and stops processing payments on
2027-03-31; its sellers move to Stripe Managed Payments. The candidates
left, both merchants of record that accept a Canadian seller:

| | Paddle | Stripe Managed Payments |
| --- | --- | --- |
| Since | 2012, independent; a merchant of record is its whole business | GA April 2026; Stripe's own product, where it moved Lemon Squeezy's sellers |
| Fee | about 5% + 50¢, subscriptions included | Stripe's processing (about 2.9% + 30¢) plus 3.5%, on the total with tax; subscriptions +0.7% (Billing) |
| On a $25 sale | about $1.75 | about $1.95 |
| Payouts | monthly | Stripe's usual (a few days) |
| Sign-up | a review of the product and site; slower | quick |
| Pay what you want with a minimum | yes | yes (Payment Links) |

**Staying free to switch:** the licence keys are signed by our own key and
checked offline, so they keep working whatever happens to the provider;
only the checkout link and the small script its webhook calls are tied to
it. Keep it that way: no provider's licence API in the app, and keep a
list of buyers (name, email, key) of our own. Moving provider is then a
new link and a new webhook parser. The hosted plan's subscriptions are
the stickier part: moving them means customers re-entering their card.

### Who can read a household's budget

The wording agreed for the sign-up page (plain words; keep it true):

> Your budget runs in its own private space on the server, kept separate
> from every other household. It's encrypted on the way between your
> devices and the server and where it's stored, backups included. No ads,
> never sold or shared, and you can download everything and leave
> anytime. Want it on your own hardware instead? The app is free to
> self-host, and I'll help you set it up.

**Say less, but nothing untrue** (decided 2026-12-04): the sign-up page
lists the protections and never claims that nobody, the operator
included, can read a budget. The operator's access goes in the privacy
policy, where PIPEDA expects it, in the usual terms: "Data is accessed
only to keep the service running, or when you ask for help." Don't write
"I can, but I won't."

"Its own private space" is the stack per household with its own database
and database user on one shared MariaDB (decided: keeps it cheap).

The operator (you) can still technically read a budget on the server.
**Decided 2026-12-04: option 1**, the protections below, with the
operator's access stated only in the privacy policy (above). If households ask for
more, revisit option 2 or 3, or help them self-host. The choices, from
cheap to a rebuild:

1. **Say so, and limit it** (small): an operator-access promise in the
   privacy policy; disk encryption at the cloud provider; the nightly
   off-server backups encrypted with the household's backup passphrase
   (device backups already do this), so the copies you hold can't be read
   without it; self-hosting offered as the answer for anyone who trusts no
   one (the app is AGPL and free).
2. **Locked while nobody is signed in** (a few weeks, risky): the
   household's data encrypted with a key that only exists while a member
   is signed in. It protects against a stolen disk or backup, not against
   the operator, who runs the code that holds the key while they're signed
   in; and it breaks what runs with no one signed in (the nightly backup,
   the Portfolio's Net Worth sync, MCP).
3. **End-to-end encryption** (a rewrite, months): the server only stores
   data it can't read, and the browser does all the work. Every page,
   Got Paid, the reports and the Portfolio are SQL on the server today;
   they'd all move into the browser (as Actual Budget does with a local
   database and encrypted sync). The assistant would still send what it
   reads to the AI provider.

The assistant sends what it reads to the AI provider (Anthropic or
OpenAI) whichever is chosen, so the sign-up page says that for Plus.

## MUI X licence

The app needs MUI X Premium, which is licensed per developer. The README
says the prebuilt images can't hold a key, so self-hosted installs show
the watermark. We asked MUI on 2026-12-04 (support request 41544) and
they answered on 2026-12-07:

- **A free or discounted licence: no.** Discounts are only for non-profits,
  schools and volume purchases; a revenue milestone or an open-source
  commitment doesn't qualify. They'd look again if that changes.
- **Hosting: yes, with one licence.** Under v9, separate instances of the
  same app for different households count as one application, so a
  Single App licence covers the hosted plans while one developer works on
  the front end. (v8 licences were multi-app by default; a Multi-app v9
  licence is only needed for several different apps.) This was the answer
  charging for hosting waited on.
- **The key in public images: under review.** A key readable in an image
  isn't a violation by itself (keys aren't checked over the network), but
  MUI asks that keys not be publicised. Their concern is the software, not
  the key: under the EULA, third parties may use MUI X only inside a larger
  product and must not get their own rights to use, extract, redistribute
  or commercialise it, which an AGPL-3.0 release with prebuilt images might
  seem to give. MUI is reviewing that internally and will answer.

**The prebuilt images stay public while MUI reviews it** (decided
2026-12-24); they hold no key. Our reply thanked them for reviewing it,
without details. Starting points if MUI objects: the repository holds no MUI X code (building from source fetches
it from npm, with the watermark unless the builder has a key); public
images can ship without a key; and since we hold all the copyright (no
outside pull requests), the licence could carry an AGPL section 7
additional permission saying MUI X isn't covered by it (to be confirmed
by MUI, or a lawyer). If the answer is no, the `mui-x-community` branch
keeps the last version that ran on MUI's free packages.

## Open questions

1. MUI's review of public prebuilt images under AGPL-3.0 (above): the rest was answered on 2026-12-07 (no discount; hosting fine with one Single App licence). The images are public meanwhile.
