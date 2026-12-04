# The app's website: about, roadmap, votes and sign-up

**Status: plan (4 Dec 2026). Not needed for the friends-and-family beta; when it comes relative to the supporter licence and hosting is to be decided. Decided: its own repository (4 Dec 2026). Open questions at the end, each with a recommendation.**

## Why

Most households have never heard of GitHub. Today the README is the only
front door, and the monetisation plan's votes, supporter licence and hosted
plans all need somewhere ordinary people can find, understand and pay.
One website does that: what the app is and who makes it, how to get it
(hosted or on your own computer), the roadmap, voting, buying, and an
account page. GitHub stays the home of the code, linked for those who
want it.

It carries out [monetization.md](monetization.md); the prices, tiers,
vote rules, the promise and the privacy wording are decided there and
not repeated here.

## The pages

Public (no sign-in, plain pages that search engines and link previews can
read):

| Page | What it says |
| ---- | ------------ |
| Home | What envelope budgeting is, in a sentence; screenshots (the Dashboard, a phone); the promise (free and complete to self-host, no ads, your data yours); two buttons: Try it hosted, Run it yourself |
| Features | A short tour of the pages, with the user guide's screenshots (`docs/user/images/`) |
| Pricing | Self-hosted: free. Supporter licence: from $25 once, what it gives. Hosted Basic and Plus. What the assistant sends to the AI provider (Plus) |
| Run it yourself | The README's quick start in plain words, with a link to GitHub for the rest |
| Guide | The user guide (`docs/user/guide.md`) |
| Roadmap | Shipped, being built, planned, and the candidates in the current round with their vote totals; past rounds' tallies |
| About | The project and why it exists, who makes it, how it's paid for (the promise again), the AGPL licence |
| Privacy, Terms | The privacy policy (including the operator's access, as monetization.md agreed) and terms, for the site and the hosted plans |
| Contact | The support email; bug reports and ideas welcome |

Signed in:

| Page | What it does |
| ---- | ------------ |
| Account | The votes you have and have spent; your licence keys (shown again, re-sent by email); your subscription (Stripe's customer portal: card, plan, cancel); the link to your hosted budget |
| Vote | Spend votes on this round's candidates (any number on one feature: no cap, as decided) |
| Admin (you only) | Add and edit candidate features, open and close a round, mark a feature planned, building, shipped or declined; the list of buyers and subscribers |

## How it works

### Accounts

An account is an email address. Everyone who pays already gives one to
Stripe, and the site uses it to match payments to accounts.

- **Sign-in by email link** (recommended, open question 4): enter your email, get a link
  valid for 15 minutes and usable once. No passwords to forget or leak.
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
  over. Quarterly rounds are the suggestion (open question 6).
- **Features** have a status (candidate, planned, building, shipped,
  declined) and a short public description. The roadmap is kept on the
  site, not generated from `docs/status.md`, which is written for
  developers (open question 7).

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
"coming soon" on the Pricing page, with an email list for news (open
question 8).

### Shape and hosting

- **One small Node app,** in the stack the app already uses, so there is
  nothing new to learn: React with Material UI (the app's look and
  theme, core components only; no MUI X, so no licence question), React
  Router 8 in framework mode, which prerenders the public pages to
  plain HTML and serves the signed-in pages and the webhooks from the
  same server; MySQL through `mysql2` (open question 2).
- **Its own repository, decided 4 Dec 2026** (private): it holds the
  business side (buyers, keys, Stripe), deploys on its own, and the AGPL
  app's repository stays only the app. The guide and screenshots are
  copied in from the app's repository when the site is built, so they
  stay in step.
- **Hosting:** on the OVHcloud server planned for the hosted households,
  behind the same reverse proxy, with its own database on the shared
  MariaDB. Before that server exists, the public pages alone can sit on
  a free static host (Cloudflare Pages or GitHub Pages) since they're
  prerendered.
- **Email:** one sending service for sign-in links, keys and setup links
  (open question 5); the domain gets SPF, DKIM and DMARC records so mail
  doesn't land in spam.

### Data

`accounts` (email, name, created), `payments` (Stripe IDs, kind, amount),
`licences` (key ID, account, tier, issued), `vote_ledger` (account,
change, reason, payment or vote it came from), `features` (title,
description, status), `rounds` (opens, closes, candidates), `votes`
(round, feature, account, count), `login_tokens` (a hash of the token,
expiry, used), `stripe_events` (IDs handled).

### Security and privacy

- Keep as little as possible: email and name. Stripe holds cards.
- Sign-in tokens stored as hashes, short-lived, single-use; rate limits
  on sign-in and checkout; CSRF protection on forms; the admin pages
  checked against an `ADMIN_EMAIL` setting.
- The Ed25519 private key and Stripe's secret only in the server's
  environment; a stolen signing key could forge supporter badges and
  votes, nothing more, so a key change is possible (keys carry their
  issue date) but not urgent.
- PIPEDA: the privacy policy covers the site and the hosted plans;
  deleting an account removes its email and name and keeps the ledger's
  numbers.
- No analytics beyond the server's own logs, or a cookie-free counter
  (Plausible-style) if numbers are wanted; nothing that needs a cookie
  banner.

## Links from the app

- The README's "Supporting the app" and the app's Support section and
  yearly ask (monetization.md, phase 2) link to the site's Pricing page.
- The app itself never sends anything to the site.

## Tests

- Unit tests: the ledger's balance, a vote per $5 of a payment, webhook
  handling with Stripe's signed test events (each event once), key
  signing checked with the app's own verifier.
- End-to-end (Playwright, as the app): signing in by link (the email
  captured by a test mailbox), Stripe test mode for each checkout,
  voting and the published tally; screenshots of the public pages on the
  cover, inner and desktop screens.

## Phases and effort

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | The public pages: Home, Features, Run it yourself, Guide, About, Roadmap (read-only), Privacy and Terms drafts; prerendered, on a static host | 2 days |
| 2 | Accounts: sign-in by email link, the email service, the Account page | 1 day |
| 3 | The supporter licence: Checkout, webhook, signing and emailing keys, the list of buyers (this is where monetization.md's phase 2 sells keys; the app's key field and badge are built in the app) | 2 days |
| 4 | Votes: features, rounds, the ledger, top-ups, the Vote and Admin pages, the published tally | 2 days |
| 5 | Hosted sign-up: subscriptions, the customer portal, a vote a month, the provisioning webhook (with monetization.md's phase 3) | 2 to 3 days |

About 9 to 10 days in all. Phase 1 can come any time after the name and
domain are chosen and the app's repository is public (the "Run it
yourself" page points at it). Phases 3 and 5 take money, so they wait for
MUI's answer, as monetization.md says.

## Open questions

1. **The name and domain.** "Envelope Budget" is a description more than
   a name, and its domains are likely taken. Recommended: choose a short
   name before phase 1, check it for trademarks and a `.ca` and `.com`
   domain, and rename the app's title to match.
2. **The stack.** Recommended: React Router 8 framework mode with
   Material UI, as above (one stack, the app's look). Alternative:
   Astro for the public pages plus a small Express API (lighter pages,
   but a second tool to learn).
3. **Where the code lives.** Decided 4 Dec 2026: its own private
   repository, not a `site/` folder here (the business side stays out of
   the public app).
4. **Signing in.** Recommended: an email link. Alternative: passkeys, as
   the app (no email needed for sign-in, but the email service is
   needed anyway, and a new device needs a way back in).
5. **The email service** (a new outside service). Candidates: Postmark
   (simple, good delivery), Amazon SES (cheapest), Resend. Recommended:
   Postmark at this size.
6. **Round length.** Recommended: quarterly, so a round's winner can be
   built before the next round. Alternative: monthly, matching
   subscribers' monthly vote.
7. **The roadmap's source.** Recommended: kept in the site's Admin page.
   Alternative: generated from `docs/status.md` (always in step, but
   written for developers).
8. **A news email list** for "hosted plans coming soon"? Recommended: yes,
   a single opt-in box on Pricing, stored as accounts without a payment.
