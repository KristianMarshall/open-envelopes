# The app's website (Open Envelopes): about, roadmap, votes and sign-up

**Status: phase 1, the public pages, is live at openenvelopes.ca (Dec 2026); phases 2 to 5 aren't started. Not needed for the friends-and-family beta; when they come relative to the supporter licence and hosting is to be decided. Decided 4 Dec 2026: the name Open Envelopes (`openenvelopes.ca`), its own private repository, the app's stack, hosted at home, passkeys, Resend, quarterly rounds, the roadmap kept on the site, a news list, a dark and glassy look in green. Nothing open; the decisions are at the end.**

## Why

Most households have never heard of GitHub. Today the README is the only
front door, and the monetisation plan's votes, supporter licence and hosted
plans all need somewhere ordinary people can find, understand and pay.
One website does that: what the app is and who makes it, how to get it
(hosted or on your own computer), the roadmap, voting, buying, and an
account page. GitHub stays the home of the code and of the install
instructions, linked for those who want to run it themselves.

It carries out [monetization.md](monetization.md); the prices, tiers,
vote rules, the promise and the privacy wording are decided there and
not repeated here.

## The pages

Public (no sign-in, plain pages that search engines and link previews can
read):

| Page | What it says |
| ---- | ------------ |
| Home | What envelope budgeting is, in a sentence; screenshots (the Dashboard, a phone); the promise (free and complete to self-host, no ads, your data yours); two buttons: Try it hosted, Run it yourself (a link to GitHub) |
| Features | A short tour of the pages, with the user guide's screenshots (`docs/user/images/`) |
| Pricing | Self-hosted: free. Supporter licence: from $25 once, what it gives. Hosted Basic and Plus. What the assistant sends to the AI provider (Plus) |
| Guide | How to use the app: the user guide (`docs/user/guide.md`), not the install |
| Roadmap | Shipped, being built, planned, and the candidates in the current round with their vote totals; past rounds' tallies |
| About | The project and why it exists, who makes it, how it's paid for (the promise again), the AGPL licence |
| Privacy, Terms | The privacy policy (including the operator's access, as monetization.md agreed) and terms, for the site and the hosted plans |
| Contact | The support email; bug reports and ideas welcome |

"Run it yourself" has no page: it links to the GitHub repository, whose
README is the install guide (decided 4 Dec 2026), so there is one copy
of it to keep up to date.

Signed in:

| Page | What it does |
| ---- | ------------ |
| Account | The votes you have and have spent; your licence keys (shown again, re-sent by email); your subscription (Stripe's customer portal: card, plan, cancel); the link to your hosted budget |
| Vote | Spend votes on this round's candidates (any number on one feature: no cap, as decided) |
| Admin (you only) | Add and edit candidate features, open and close a round, mark a feature planned, building, shipped or declined; the list of buyers and subscribers |

## How it works

### Accounts

An account is an email address with one or more passkeys. Everyone who
pays already gives an email to Stripe, and the site uses it to match
payments to accounts.

- **Passkeys** (decided 4 Dec 2026), as the app signs in: the same
  `@simplewebauthn` packages and the same flow, so nothing new to learn.
  No passwords to forget or leak.
- **Adding a passkey takes an email link** (15 minutes, usable once, as
  the app's one-time links): after the first purchase or the news list,
  the email says "Set up your sign-in"; a new device, or a lost one, asks
  for a link from the sign-in page. Passkeys synced by Google or Apple
  mostly make that unnecessary.
- Buying before signing in creates the account from the checkout's email.
- Sessions in a cookie (`express-session` with the MySQL store, as the
  app does).

### Votes

The site keeps the record of votes, which replaces the form and
counting by hand of monetization.md's "Counting" (the site is that page):

- **A ledger,** one row per change: +N when a licence or top-up is paid
  (a vote per $5), +1 for each month of a subscription paid (Basic or
  Plus), −1 for each vote cast. The balance is the sum. Nothing is ever
  updated in place, so the history explains every number.
- **Rounds:** you open a round with a list of candidates and close it on
  a date; the tally is published on the Roadmap page. Unused votes carry
  over. **Quarterly** (decided), so a round's winner can be built before
  the next round opens.
- **Features** have a status (candidate, planned, building, shipped,
  declined) and a short public description. The roadmap is kept in the
  site's Admin page (decided), written for households; ideas are copied
  over from `docs/status.md` by hand, since the board is written for
  developers.

### Payments (Stripe Managed Payments)

- Checkout pages for: the supporter licence (pay what you want from
  $25), vote top-ups ($5 each, a quantity; only for an account that has a
  licence or a subscription, as decided), and the hosted plans.
  First check which Checkout options Managed Payments supports (a
  customer-chosen amount with a minimum, a quantity, subscriptions).
- **Webhooks** (signature checked, each event handled once by its ID):
  a completed checkout adds the votes, and for a licence signs a key and
  emails it; a paid subscription invoice adds a vote; a cancelled
  subscription starts the hosted plan's leaving steps (monetization.md,
  "Signing up, paying, leaving").
- **Licence keys** are signed here with the Ed25519 private key, which
  lives only in the site server's environment. The app still checks them
  offline with the public key (monetization.md, phase 2); nothing in the
  app ever calls the site.
- The site keeps its own list of buyers (name, email, key), so moving
  from Stripe to Paddle later is a new checkout and webhook parser only.

### Hosted sign-up

Choosing Basic or Plus goes through Checkout; its webhook runs the
provisioning script of monetization.md's phase 3 (database, `.env`,
Compose project) and emails the household its setup link, which also
shows on the Account page. Until the cloud server exists this part is
"coming soon" on the Pricing page, with a box to be told when it opens
(decided): single opt-in, stored as an account without a payment, one
email when hosting opens, an unsubscribe link in every email.

### Shape and hosting

- **One small Node app,** in the stack the app already uses, so there is
  nothing new to learn: React with Material UI (the app's look and
  theme, core components only; no MUI X, so no licence question), React
  Router 8 in framework mode, which prerenders the public pages to
  plain HTML and serves the signed-in pages and the webhooks from the
  same server; MySQL through `mysql2` (decided 4 Dec 2026).
- **Its own repository, decided 4 Dec 2026** (private): it holds the
  business side (buyers, keys, Stripe), deploys on its own, and the AGPL
  app's repository stays only the app. The guide and screenshots are
  copied in from the app's repository when the site is built, so they
  stay in step.
- **Hosting: at home** (decided 4 Dec 2026), as dev and prod run today:
  a Portainer stack on the TrueNAS, its own database on the home
  MariaDB, and SWAG serving `openenvelopes.ca`. What that takes, and
  accepts:
  - **banIP:** its allowlist lets in only Canada and the US, and it
    stays that way (decided 4 Dec 2026): the site is reachable from those
    two countries only. banIP works on addresses and ports, not host
    names, so the site couldn't be opened alone; Stripe's webhooks come
    from the US. The other choices are in the site's `docs/deploy.md`.
  - **Outages:** when power or the internet is out at home, the site,
    checkout and sign-in are down; Stripe retries webhooks for up to 3
    days, so nothing paid is lost. An outside uptime monitor tells you.
  - **The ISP:** residential plans usually forbid business servers; a
    small risk at this size.
  - **Moving:** the site moves to the OVHcloud server with the hosted
    plans (monetization.md, phase 3): the same compose file, a database
    dump and a DNS change.
- **Email: Resend** (decided 4 Dec 2026; 3,000 emails a month free) for
  set-up links, keys and setup links; the domain gets SPF, DKIM and
  DMARC records so mail doesn't land in spam.

### Data

`accounts` (email, name, created, news opt-in), `passkeys` (as the
app's), `payments` (Stripe IDs, kind, amount),
`licences` (key ID, account, tier, issued), `vote_ledger` (account,
change, reason, payment or vote it came from), `features` (title,
description, status), `rounds` (opens, closes, candidates), `votes`
(round, feature, account, count), `email_links` (a hash of the token,
expiry, used), `stripe_events` (IDs handled).

### Security and privacy

- Keep as little as possible: email and name. Stripe holds cards.
- Email links' tokens stored as hashes, short-lived, single-use; rate
  limits on sign-in, email links and checkout; CSRF protection on forms; the admin pages
  checked against an `ADMIN_EMAIL` setting.
- The Ed25519 private key and Stripe's secret only in the server's
  environment; a stolen signing key could forge supporter badges and
  votes, nothing more, so a key change is possible (keys carry their
  issue date) but not urgent.
- PIPEDA: the privacy policy covers the site and the hosted plans;
  deleting an account removes its email and name and keeps the ledger's
  numbers.
- Visits counted by the owner's self-hosted Plausible
  (`plausible.ourhippocampus.ca`, decided 4 Dec 2026): no cookies, no IP
  address stored, so no cookie banner; the Privacy page says so.

## Links from the app

- The README's "Supporting the app" and the app's Support section and
  yearly ask (monetization.md, phase 2) link to the site's Pricing page.
- The app itself never sends anything to the site.

## Tests

- Unit tests: the ledger's balance, a vote per $5 of a payment, webhook
  handling with Stripe's signed test events (each event once), key
  signing checked with the app's own verifier.
- End-to-end (Playwright, as the app): signing in with a test passkey
  (the app's helpers), adding one from an email link (Resend replaced by
  a test mailbox), Stripe test mode for each checkout,
  voting and the published tally; screenshots of the public pages on the
  cover, inner and desktop screens.

## Phases and effort

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | The public pages: Home, Features, Pricing ("coming soon"), Guide, About, Roadmap (read-only), Privacy and Terms drafts; prerendered; the Docker image and compose file for the stack at home, and notes for SWAG and the banIP exception | 2 days |
| 2 | Accounts: passkeys, email links through Resend, the Account page, and the news box on Pricing (it needs the database and email) | 1.5 days |
| 3 | The supporter licence: Checkout, webhook, signing and emailing keys, the list of buyers (this is where monetization.md's phase 2 sells keys; the app's key field and badge are built in the app) | 2 days |
| 4 | Votes: features, rounds, the ledger, top-ups, the Vote and Admin pages, the published tally | 2 days |
| 5 | Hosted sign-up: subscriptions, the customer portal, a vote a month, the provisioning webhook (with monetization.md's phase 3) | 2 to 3 days |

About 9.5 to 10.5 days in all. Phase 1 can come any time after the
domain is registered and the app's repository is public (Run it
yourself links to it). Phases 3 and 5 take money, so they wait for
MUI's answer, as monetization.md says.

## Decisions (4 Dec 2026)

1. **The name: Open Envelopes,** `openenvelopes.ca` (and `.com`, held so
   nobody else takes it, redirecting to `.ca`); both were unregistered in an RDAP lookup on
   4 Dec 2026, and no envelope app of that name was found.
   **Both registered at Namecheap on 4 Dec 2026**; the site is
   `openenvelopes.ca`, and `.com` redirects to it. DNS for the site and
   Resend's records are set at Namecheap. The
   app's own title, README and web app manifest take the name too, as a
   small change in the app when phase 1 ships. Nearby names already in
   use, to stay clear of: Envely, Envelopes, Envy, Envo, EnvePlan,
   Mvelopes, Goodbudget.
2. **The stack:** React Router 8 framework mode with Material UI, as the
   app (not Astro).
3. **Where the code lives:** its own private repository, not a `site/`
   folder here (the business side stays out of the public app).
4. **Signing in:** passkeys, with email links to add one (not email links
   alone).
5. **The email service:** Resend (not Postmark or Amazon SES).
6. **Round length:** quarterly.
7. **The roadmap:** kept in the site's Admin page, not generated from
   `docs/status.md`.
8. **A news list:** yes, a single opt-in box on Pricing.
9. **Hosting:** at home on the TrueNAS until the hosted plans move to
   OVHcloud (not a static host for the public pages, not OVH from the
   start).
10. **Run it yourself:** a link to GitHub, no install page on the site.
11. **The look:** dark and glassy (see-through cards, a soft glow), in
    green: `#4ADE80` to `#A3E635` on the dark page, `#15803D` where green
    sits on white; it goes with money. Mockup:
    `design/home-mockup-green.png` in the site's repository. The app's
    default colour changes to match later, in its own change with the
    rename (decided 4 Dec 2026).
14. **The logo** is the app's own (the money envelope) in night colours:
    a slate envelope and a green bill (`#6EE7A0`), with a soft green glow
    on the page. Only the colours change; `design/night-logo.py` in the
    site's repository makes `design/logo-night.png` from the app's
    `eb-frontend/src/Assets/moneyEnvelope.png`. The app takes it too, in
    the same change as its new default colour and the rename.
12. **The guide** is converted to HTML with `marked` when the site is
    built (a dev dependency; nothing extra sent to the browser).
13. **The repository** is `~/Repos/open-envelopes` (branch `main`); you
    push it to GitHub.
