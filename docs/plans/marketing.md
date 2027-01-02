# Telling people about Open Envelopes

**Status: plan (21 Dec 2026), at stage 1, the family beta. Since then: the repository is public with a description and topics (23 Dec), the prebuilt images stay public while MUI reviews them, the CSV import is on prod, the site's sitemap, titles and Search Console are done, and the beta's questions are written. Changed on 31 Dec 2026: self-hosting is announced when the hosted beta opens to the public, not before it (stages 3 to 5). The rest below is as decided on 21 Dec. The six questions are answered; the decisions are at the end. Prices, ad offers and most rules were checked at the source on 21 Dec 2026; what couldn't be is marked "not confirmed". It builds on what is decided in [monetization.md](monetization.md) (the promise, prices, votes, hosting) and [website.md](website.md) (the name, the site, the news list) and doesn't repeat it.**

## In short

1. **One opening for both.** Self-hosting is open already, without having
   been announced. It's announced when the hosted beta opens to the public,
   so everyone who hears about the app can use it: hosted, or free on their
   own computer.
2. **Family beta, then the opening, then one community at a time.** Each
   community gives one good chance, so spend it after strangers have
   installed the app without help.
3. **Lead with payday, not with the feature list.** "You're paid, press
   Got Paid, every envelope fills" is the thing to show.
4. **Say the weak points first.** No bank sync, a watermark, built with AI
   agents: each will be the top comment if someone else finds it.
5. **Free Google first, paid Google later.** Being found in search is free
   and can start the day the site is live. Paid ads wait until there is a
   hosted plan to buy, then start as one capped $600 CAD test.
6. **Until then the spending is time:** about two hours a week, more over
   the 2026 holidays and in launch week.
7. **A store listing comes with hosting.** Self-hosters don't need one
   ("App stores" below).

## Who it's for

| | Who | What they want | When |
| --- | --- | --- | --- |
| **1** | Self-hosters who budget for a household: already run Docker, dislike paying a subscription to see their own money | Their data at home, an install that doesn't break, something their partner will also use | Now; announced at the opening |
| **2** | Canadian households who budget by envelope, or left YNAB over its price | Simple, shared, a fair price, data in Canada | At the opening; the news list until then |
| **3** | People who want an AI agent to work with their budget (MCP, Claude Code, a local model) | Real tools with approval, not a chatbot on top | After the opening, as a second story to the self-hosters |

Not for: people who want every bank transaction to appear by itself. Say
so, and they won't be disappointed.

## What we say

**One line:** Envelope budgeting for your household, on your own computer.

**One paragraph:** When you're paid, Open Envelopes splits the money into
envelopes: rent, groceries, savings. Every purchase comes out of one, so
you always know what's left to spend. It runs on your own computer, it's
free, and nobody sells your data. Everyone in the household signs in with
their own fingerprint or face.

**Three things to show, in this order:**

| Point | Proof to show |
| ----- | ------------- |
| **Payday takes one button.** Got Paid fills every envelope from its budget. | A 20-second clip: Available to Budget, Got Paid, the envelopes filling |
| **It looks after itself.** Nightly backups, encrypted copies on your own devices, updates that make a backup first and go back if the new version doesn't start. | Settings > Backups; the restore on a new install's first screen |
| **An assistant that asks first.** It reads a statement or a receipt and proposes the entries; you approve each one, and can undo it. Off unless you turn it on, and it can run on a local model. | A clip: a CSV or receipt attached, the cards, Approve, Undo |

Keep for the Features page, not the headline: Net Worth, the Portfolio,
formulas, charts, colours, privacy mode.

**Words to be careful with:**

- "Nobody sees your data": true for self-hosting only with the README's
  exceptions (the AI provider, Yahoo Finance, the update check). For the
  hosted plan use only the wording agreed in monetization.md.
- "Goes back by itself": a rollback hasn't been seen on a real install yet
  (`docs/status.md`). See it once before making it a headline.
- "Free forever" is fine for the self-hosted app: it's the promise.

## Where it stands beside the others

Prices are from the vendors' own pages, read on 21 Dec 2026 (PikaPods'
from Actual's docs, dated November 2025). Check again before publishing a
comparison.

| App | Price | What people pick it for | Us, honestly |
| --- | ----- | ----------------------- | ------------ |
| **Actual Budget** | Free, open source; about $1.50 USD a month hosted on PikaPods | The default answer for self-hosted envelope budgeting; bank sync through SimpleFIN and GoCardless | The one we'll be compared with. It has bank sync and a community; we show payday, the assistant and the self-updating install |
| **YNAB** | $14.99 USD a month or $109 USD a year | The method, the teaching, bank sync, phone apps | Free, or $10 CAD (US$7) a month hosted; no bank sync, no app store app |
| **Goodbudget** | A free plan with 10 regular and 10 annual or goal envelopes, 1 account and 2 phones; Premium $10 USD a month or $80 USD a year | Simple shared envelopes, typing purchases in | The nearest in spirit; we have no envelope limit. Premium has bank sync, for US banks only |
| **Monarch** | $14.99 USD a month or $99.99 USD a year (Core); Plus $199.99 USD a year | Everything synced in one view | A different job; not a target |

Two things follow:

- **Don't sell hosting on price alone.** Hosted Actual costs less than
  Basic will. Sell Canada, the setup done for you, and a person who
  answers email.
- **Don't write "better than Actual".** Its users are the audience. "Here
  is a different take, and here is what it doesn't do" lands better.

## Before anyone is invited: what would sink a launch

"Launch" in the last column is the opening (stage 3).

| What a stranger hits | What to do | Blocks |
| -------------------- | ---------- | ------ |
| **The one-command install needs public images,** which wait for MUI's answer | Hold the launch until `docker run ...` works for a stranger. If MUI says no, decide then: build from source only, or go back to MUI's free packages | Launch |
| **The website runs at home.** A post on Reddit or Hacker News is read everywhere, by many people at once | It is open to every country since 30 Dec 2026 (it let in only Canada and the US before). Link posts for self-hosters to the **GitHub repository**, and others to the [public demo](../ops/public-demo.md), which needs no account | Launch |
| **The watermark** on tables and charts of a free install | Launch with it (decided). Say it, and why, near the top of the README. Kristian may buy a key for the hosted plan and their own installs, but it isn't packaged for self-hosters, so theirs keep the watermark unless they add a key of their own | Public release |
| **No bank sync, and no import without an AI model** | Say "no bank sync" in the README and on Features. **Build a plain CSV import before the launch:** people who don't use the assistant need a way to bring in their history. It gets its own plan first | Launch (the import); public release (the wording) |
| **Built largely with AI agents,** which the public history and `AGENTS.md` will show | Say it in the first post, with what backs it up: a developer who uses it for their own money, the tests, the backups. r/selfhosted asks for this anyway | Launch |
| **The repository has no description, topics, tags or releases** | Fill them in, and tag a release (below: a clock starts with it) | Public release |
| **The README's screenshots** are from the old name and look (the Dashboard's shows v2.19.3) | Comes with the rename, already in progress | Public release |
| **People who can't self-host have nowhere to go** | The news box (website phase 2) live before the launch, or those visits are lost | Launch |

Dollar amounts show as `$1,234.56` everywhere. That's fine for Canada, the
US and Australia; tell others it's dollars only for now.

## The stages

Each stage starts when the one before has met its gate, not on a date. The
months are a guess at the earliest. New Year is budgeting season, and this
one is too close to use.

### 1. Friends-and-family beta (January and February)

- 3 to 5 households, at least two who have never used envelopes. The
  hosted-at-home beta is already planned; ask one person who runs Docker to
  do the self-hosted install from the README alone, while you watch and
  don't help.
- Ask each of them, after a week and after a month: what did you think it
  was for? Where did you get stuck? What did you use before? Their own
  words for it are better headlines than ours.
- Ask whether you may quote them, first name only.

**Gate:** 3 households still entering purchases after 4 weeks, and one
self-hosted install done without help.

### 2. Public, quietly (since 23 December 2026)

- The secrets and personal-data scan, then the repository goes public with
  a description, topics (`self-hosted`, `budgeting`, `envelope-budgeting`,
  `personal-finance`, `docker`, `mcp`), and a **tagged release** with notes
  written for people. A release every time from then on.
- The website's public pages and the news box go live.
- Make the material once: 6 screenshots with demo data
  (`scripts/demoData.js`), the two clips above, and a 90-second video from
  install to first payday.
- Tell nobody but the beta households. Fix what the first strangers report.

**Gate:** public images allowed, 5 installs by strangers or acquaintances
that needed no fix from you, nothing serious open in `KNOWN_ISSUES.md`.

### 3. The opening: the hosted beta and self-hosting together

- **The hosted beta opens to the public,** in small batches, the news list
  first if there is one by then. What it needs before anyone pays is in
  [monetization.md](monetization.md) ("Phase 3").
- **Self-hosting is announced in the same post:** you can also run it
  yourself, for free.
- **The first post goes in Aspire Budgeting's subreddit.** The app started
  from that spreadsheet. Say so, say what the sheet still
  does better, and link the [public demo](../ops/public-demo.md). Aspire's
  [community page](https://aspirebudget.com/community) asks people who share
  a tool to say that they made it, what it costs and what access it needs.
  Read the subreddit's own rules on the day.
- It's also when to try Canadian personal-finance writers and the "best
  budgeting apps in Canada" lists, for group 2.

**Gate for the next stage:** the first households from outside the family
have signed up and can use it, and questions you can keep up with.

### 4. The other communities (after the opening)

One place at a time, a week or more apart, so each one's feedback improves
the next. Stay at the keyboard for the first few hours and answer everyone.

| Order | Where | What to know |
| ----- | ----- | ------------ |
| 1 | **r/selfhosted** | As soon as it's allowed: a project must have been public for 3 months (Kristian, 31 Dec 2026). Counted from 23 December, when the repository went public, that is about 23 March 2027. Outside sources disagree on whether it must say how AI was used; say it anyway. Read the rules on the day |
| 2 | **Selfh.st** and other self-hosting newsletters and podcasts | A short, personal note. They look for new releases |
| 3 | **Show HN** | The title starts with "Show HN"; something people can try, not a landing page or a fundraiser. Link to GitHub. The angle: an assistant that can only change your money with your approval, and undo |
| 4 | **awesome-selfhosted** | Takes projects whose first *release* is more than 4 months old, so the tag in stage 2 starts this clock. Text written by an AI gets you banned, and its guide tells agents not to draft entries: write and submit this one yourself |
| 5 | **AlternativeTo** (YNAB, Actual, Goodbudget), MCP server lists | Listings that keep bringing a few people for years |

**Skip:** r/opensource (since October 2026 it bans AI-assisted projects and
wants several contributors and a project a year old; second-hand), and Product Hunt and paid ads until there is a
hosted plan to click on. In r/ynab and r/PersonalFinanceCanada answer
questions as a person; don't post the app unless their rules allow it.

**Write the posts yourself.** These readers spot AI text, and some places
ban it. What to put in, in your order and words: why you built it and how
long you've used it, what payday looks like, the clip, what it doesn't do
(no bank sync, the watermark, dollars only), how AI was used, the licence
and the promise, one question you want answered. Leave the price out where
the place doesn't ask for it; the README covers it.

**Gate for the next stage:** installs still being updated a month later,
and questions you can keep up with.

### 5. Supporters

- **The supporter licence** comes a few weeks after the opening, not in it:
  first something free, then a way to say thanks. Announce it in release
  notes and to the news list.
- **Each quarterly voting round is news:** open a round, publish the tally,
  ship the winner, thank the voters. That's four honest reasons a year to
  write to people.

## App stores

A listing fits group 2, so it comes with hosting. Self-hosters don't
need it: they install the web app from their own address.

| What | What it changes |
| ---- | --------------- |
| **One listing, many addresses** | A Trusted Web Activity (Android's wrapper for a web app) shows full screen only for a site that names the app in a file it serves. Hosted households are on addresses we control; every self-hosted install has its own. So a listing is much easier for hosting; a self-hosted app would need a screen that asks for the address. Our reading, not tested, passkeys included |
| **Google Play: $25 USD once** | A personal account opened after 13 Nov 2023 needs 12 testers opted in for 14 days in a row before release. The beta's households are too few: friends, family and other developers from January, then the post in Aspire's subreddit when hosting opens ([steps](../ops/google-play.md)) |
| **Google Play: paying** | People may sign in to a plan bought on our site. The app may mention the site but not link to a way to pay there |
| **Apple: $99 USD a year** | A repackaged website is refused, so it needs more than a wrapper. The reviewer needs a demo login, and people must be able to delete an account they made in the app |
| **Apple: paying** | Licence keys may not unlock features, so the supporter key's field may have to be left out there. A plan bought on our site may be used in the app, but may then have to be sold as an in-app purchase too, which changes the price sums and Stripe's part |
| **Advertising** | Google's app-install ads need a store listing. They aren't part of the $600 test |

Android first: it's cheaper, and the app is used daily on Android already.
Until there is a listing, say "installs from the browser", not "in the app
store". Read both stores' rules again before building.

## Google and advertising

### Free, from the day the site is live

| What | What it does | Your part |
| ---- | ------------ | --------- |
| **Google Search Console** | Tells Google the site exists, shows which searches bring people and which pages it can't read. Free, and paying doesn't make it faster | Add `openenvelopes.ca`, prove it's yours with a DNS record at Namecheap, submit the sitemap. Done Dec 2026 |
| **Bing Webmaster Tools** | The same for Bing | Sign up and add the site |
| **YouTube** | The 90-second video and the clips, found in Google too | A channel in the app's name |
| **The monthly page** (next section) | What actually gets found: a page that answers a question | Write it |

The site needs a sitemap, and a title and description per page, to get the
most from this.

**Not available to us:** a Google Business Profile (the map listing) is for
businesses that meet customers in person, and Google Ad Grants (free ads)
is for charities.

Search is slow: expect months, not days. That's the reason to start early.

### Google Ads: the "free" credit

Google's offer for new advertisers in Canada has been **$600 CAD of credit
after you spend $600 CAD** of your own. It matches your spending; it isn't a
free start. Today's amount is not confirmed: Google shows it only at
sign-up. The amount and the 60-day limits are from a July 2025 copy of the
Canadian terms:

- You have 60 days to spend your part, not counting tax. Checking can then
  take up to 42 days (Google's help page) before the credit arrives. The
  credit expires 60 days later.
- Only for a business new to Google Ads, once per advertiser, and the
  account must be under 14 days old when the offer is claimed. So **don't
  open an account to try it out:** that can use up the offer.
- When the credit runs out, Google charges your card. Set an end date.

Microsoft's (Bing's) $500 credit isn't for us: it's only for new customers
in the United States who were emailed the offer.

### Is it worth it? Not yet

A rough sum, to be replaced by real numbers from Google's Keyword Planner:

| | |
| --- | --- |
| A click in finance | about $5 to $15 CAD (benchmarks for all of finance; WordStream's US average is $3.39 USD; none found for budgeting apps) |
| $600 of yours plus $600 of credit | about 80 to 240 visits |
| If 3 in 100 visitors subscribe (a guess) | 2 to 7 households |
| What they pay in a year on Basic ($10 a month) | about $240 to $840 CAD, before fees and the server |

So even with the credit doubling it, a first campaign probably loses money
in its first year. Before hosting opens it would earn nothing at all: the
visitor can't buy anything, and most people searching Google for a budget
app won't install Docker.

### When hosting opens: one small test

- **Start when** hosting is open, the site has run for a month without an
  outage, and at least 10 households pay. Then we know the page sells.
- **Budget:** $600 CAD in all, an amount Kristian accepts losing. $12 a
  day for 50 days: $10 a day would need all 60 days, and one slow day
  would lose the credit. Stop after two weeks if nobody has signed up.
- **Search ads only, Canada only.** Turn off the Display Network, search
  partners and Google's automatic suggestions. Canada only also fits
  "your data stays in Canada".
- **A few exact searches:** "envelope budgeting app", "envelope budget app
  canada", "ynab alternative canada". Block "free template", "printable",
  "excel", "jobs", "login". Bidding on "ynab" as a search is usual; don't
  put its name in the ad's text.
- **Measure without Google's tag,** so the site stays free of cookies: a
  label in each ad's link (`?utm_source=google&utm_campaign=...`), counted
  in Plausible, and sign-ups counted by hand.
- **Keep going only if** a new household costs less than it pays in a year
  (about $120 on Basic, $180 on Plus; $84 and $144 at the early price).

A first ad, to edit:

> **Envelope Budgeting in Canada** | **Fill Every Envelope on Payday** |
> **From $10 a Month**
>
> Split each paycheque into envelopes and always know what's left to spend.
> No ads, never sold, leave anytime.

If there's money to spend before then, a small sponsorship of a self-hosting
newsletter or podcast reaches people who can use the app today. Ask for the
price first.

## Between launches: a small routine

About two hours a week. If there's less, drop the monthly page first:

- **Release notes for people,** once a month at most: one screenshot, what
  changed for you, what's next. The same text goes on GitHub and the site.
- **Answer everything** within a couple of days: issues, email, comments.
  For an app by one person this is the marketing.
- **One useful page a month on the site,** something people search for:
  "Envelope budgeting when you're paid every two weeks", "Budgeting as a
  couple with shared envelopes", "Moving from YNAB" (only once there is a
  sensible way to do it). Useful without the app.

## How we'll know it's working

The app sends nothing home, and that stays. So we count only what is
visible from outside:

| What | Where | A good first year (a guess, to correct after stage 4) |
| ---- | ----- | ---- |
| Strangers who use it | Issues, email, discussions (image downloads only roughly: every update counts too) | 50 households we've heard from |
| Interest | GitHub stars | 500 |
| Waiting for hosting | News list | 100 |
| Paying | Supporter licences | 10 to 20 (about $250 to $500 CAD) |
| Where they come from | Plausible on the site; GitHub's traffic page (it keeps 14 days, so note it weekly after a launch) | |

Two questions matter more than the numbers: do people still use it after a
month, and do they tell anyone? If launches bring visits but few installs,
the README or install is the problem. If installs stop being used, it's the
app, and more promotion won't help.

## What we don't do

No trackers (Google's and Meta's ad tags included), affiliate links, paid
reviews, invented testimonials, "only 3 spots left", or asking friends for
upvotes. The promise covers how we tell people as well as how we charge. It
says the app never *shows* ads; advertising the app itself doesn't break it.

## First steps

Kristian has much more time than usual over the holidays, except 24 to 27
December 2026, so the bigger pieces go there.

| | What | Who |
| --- | --- | --- |
| 1 | Name the 3 to 5 beta households, one of them comfortable with Docker | You |
| 2 | A plan for the CSV import (columns, duplicates, accounts, undo), then build it | Agent, with your go |
| 3 | README: a "What it doesn't do" section near the top (no bank sync, the watermark, dollars only, how it's built) | Agent |
| 4 | The beta's questions as a one-page form or email | Agent drafts, you send |
| 5 | A shot list for the two clips and the video | Agent drafts, you record |
| 6 | The website: a sitemap, and a title and description per page | Agent, in the site's repository |
| 7 | Search Console and Bing Webmaster Tools, once the site is live | You (they need your Google and Namecheap accounts) |

## Decisions (21 Dec 2026)

1. **Self-hosters and households together** (changed 31 Dec 2026; it was
   self-hosters first). Self-hosting is announced when the hosted beta opens
   to the public. Any store listing comes when hosting opens.
2. **Launch with the watermark,** said plainly. Kristian may get their own
   MUI key, but it isn't packaged for self-hosters.
3. **The name on it:** Kristian Marshall, the full name, with "I built
   this for my household".
4. **A plain CSV import before the launch,** for people who don't use the
   assistant. It no longer waits for the beta to ask.
5. **Time:** about two hours a week as the plan's normal pace, and much
   more over the 2026 holidays.
6. **Ads:** $0 until hosting opens, then one $600 CAD test. Losing about
   that much is acceptable.

## Sources

Read on 21 Dec 2026, some as copies saved up to two months earlier. Rules,
prices and offers change: check on the day.

**Read at the source**

- [awesome-selfhosted: contributing](https://raw.githubusercontent.com/awesome-selfhosted/awesome-selfhosted-data/master/CONTRIBUTING.md), [Show HN guidelines](https://news.ycombinator.com/showhn.html)
- Prices: [YNAB](https://www.ynab.com/pricing), [Actual on PikaPods](https://actualbudget.org/docs/install/pikapods), [Goodbudget](https://goodbudget.com/?p=12285), [Monarch](https://www.monarch.com/pricing)
- Google: [how the ad offers work](https://support.google.com/google-ads/answer/6388096), [Business Profile eligibility](https://support.google.com/business/answer/13763036)
- [Microsoft Advertising's offer](https://ads.microsoft.com/)
- Stores: [Play's testing rule](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en), [Play's fee](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en), [Play's payments policy](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en), [Apple's review guidelines](https://developer.apple.com/app-store/review/guidelines/), [Apple's fee](https://developer.apple.com/programs/whats-included/), [Trusted Web Activities](https://developer.android.com/develop/ui/views/layout/webapps/guide-trusted-web-activities-version2)

**Second-hand or not confirmed**

- r/selfhosted and r/opensource: [Dan Brown on the r/opensource rules](https://danb.me/blog/opensource-sub-rules/), [WillItStay's copy of r/selfhosted's rules](https://willitstay.com/r/selfhosted), [Help Net Security](https://www.helpnetsecurity.com/2026/10/26/reddit-r-opensource-ai-ban/) (from the first draft, not read again)
- Google's Canadian credit: [a July 2025 copy of the terms](https://www.exactmetrics.com/docs/google-ads-credit-terms-and-conditions/); [Google's own page](https://business.google.com/ca-en/google-ads/) didn't show an amount
- Click prices: [WordStream](https://www.wordstream.com/blog/google-ads-cost) (read again), [Backlinko](https://backlinko.com/how-much-does-google-ads-cost) (from the first draft, not read again)
- From the first draft, not checked again: [sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), Google Ad Grants being for charities, and what Selfh.st and AlternativeTo accept
