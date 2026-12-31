# Open Envelopes in the App Store and on Google Play

**Status: in progress. Android: the app works (0.2.0 on the Fold, 22 Dec 2026), and what Google's review needs is built (0.3.0, 31 Dec 2026): the demo without an account, the assistant's notice and report button, the account deletion page, a signed build and the store page. Next is Google's test with 12 people: [the steps](../ops/google-play.md). iPhone: later.**

## Recommendation

Build one small app for iPhone and Android with **Expo (React Native)**. It
asks for a budget's address, then shows that household's own server in a web
view. It **signs in through the phone's own browser**, not inside the web view.

- One app covers all three kinds of address: hosted subdomains, Tailscale
  names and people's own domains.
- The web app stays the only user interface. An update to a household's
  server reaches the app with no store release.
- Release on Android first, with the friends-and-family beta as the testers
  Google requires. iPhone follows.
- The app sells nothing and mentions no prices.
- Build and test it during the beta. The public listing waits until hosting
  opens, as the marketing decision of 21 Dec 2026 has it.

Start with a short trial (phase 0). The sign-in is the part most likely to
fail, and nothing should be paid for or published before it works.

What the stores add is being found and trusted. On Android the installed web
app already does nearly everything this one would, and it stays available.

## What decides it

### Every household has its own address

This rules out the usual wrappers, which are built for one known site.

| Address | Known when the app is built? | Can we put store files on it? |
| --- | --- | --- |
| `<name>.openenvelopes.ca` (hosted, agreed 21 Dec 2026) | The parent domain only | Yes |
| `budget.<tailnet>.ts.net` | No | Only through a new version of the app they run |
| Their own domain | No | Same |

### Passkeys only work in a web view for sites tied to the app

- **iPhone:** an Apple engineer says passkeys work in a web view when the app
  lists the site as an associated domain, and to use the system sign-in
  window for any other site
  ([Apple forum](https://developer.apple.com/forums/thread/723273)). A
  wildcard such as `*.example.com` is allowed
  ([Apple](https://developer.apple.com/documentation/xcode/supporting-associated-domains)),
  so it could cover hosted households but never Tailscale or own domains.
- **iPhone, the other way in:** an entitlement allows passkeys for any site,
  but it is for real web browsers and needs an organization account
  ([Apple](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.web-browser.public-key-credential)).
- **Android:** a web view needs a file on the site naming the app. Without
  control of the site, Google says to use a browser tab
  ([Android](https://developer.android.com/identity/passkeys/architecture)).
  Android's web view also lacks the passkey autofill our sign-in screen uses
  ([Android](https://developer.android.com/identity/sign-in/credential-manager-webview)).

So sign-in happens in the system browser window, for every household alike:

1. The app opens `<address>/app-sign-in` in that window, with a challenge.
2. The person uses their passkey there, as they do today.
3. The server sends the app a one-time code, valid for a minute or so.
4. The web view trades the code, plus a secret only the app knows (PKCE), for
   the normal session cookie.

This is new backend work in the auth code. The hashed, single-use tokens of
`passkeyLink` are the pattern to follow. Adding a passkey in Settings has to
open in the same window.

**`<name>.openenvelopes.ca` works with this plan.** Each household's passkeys
stay tied to its own subdomain, and nothing about the address has to change
for the app. Keep each address fixed once a household has registered: a new
name means new passkeys.

## The options compared

| Option | Any address | Passkeys | Fit |
| --- | --- | --- | --- |
| **Expo with a web view** (recommended) | Yes | Yes, through its [sign-in window](https://docs.expo.dev/versions/latest/sdk/webbrowser/) | React, which you know. Opening a web address is the web view's normal use. [Builds and submits without a Mac](https://docs.expo.dev/submit/ios/) |
| **Capacitor, opening the server** | Only with settings its [own source](https://github.com/ionic-team/capacitor/blob/main/cli/src/declarations.ts) marks "not intended for use in production" (`server.url`, `allowNavigation`) | Needs a sign-in plugin | Against its design |
| **Capacitor, with our screens inside the app** | Yes | Needs the same sign-in work | What Capacitor is for, but the app and each server can be on different versions, and the cookie, CORS and live updates all need rework. Puts MUI X and the AGPL front end in the store binary |
| **Trusted Web Activity** (Android only) | No: [every address is listed in the app](https://developer.chrome.com/docs/android/trusted-web-activity/multi-origin), and others show a browser bar | Yes, it is Chrome | Good for one site. No iPhone |
| **Separate Swift and Kotlin apps** | Yes | Yes | The most control, but two codebases in two new languages |
| **Web app only** (today) | Yes | Yes | Free, but not in the stores |

Home Assistant is a close precedent. Its
[App Store app](https://github.com/home-assistant/iOS) connects to each
person's own server and shows it in a web view.

## Store rules that shape the app

Apple's rules were read on 21 Dec 2026, in the
[version of 16 October 2026](https://developer.apple.com/app-store/review/guidelines/).

### Apple: more than a repackaged website (4.2)

This is the **biggest risk of rejection**. The app must "elevate it beyond a
repackaged website". The first version therefore has:

- a screen to add and switch between budgets;
- an app lock with Face ID or fingerprint;
- its own "can't reach your budget" screen;
- backups saved through the phone's share sheet;
- a demo budget that opens without an account.

If Apple still refuses, a home-screen widget with envelope balances is the
next thing to add. Whether this list is enough is a guess.

### Reviewers need a way in

Apple asks for a demo account or an approved demo mode (2.1), and Google
wants [sign-in details](https://support.google.com/googleplay/android-developer/answer/10788890?hl=en).
A reviewer can't use your passkey. A **demo server** that signs visitors in
by itself and resets every night solves it. `scripts/demoData.js` can already
fill one. (The site no longer lets in only Canada and the US since 30 Dec 2026,
so it can run at home.) The [public demo](../ops/public-demo.md) already shows the
app without an account, and since 0.3.0 the store app opens it from its first
screen, so no demo server is needed for Google.

### Paying for the hosted plan

| | Apple | Google |
| --- | --- | --- |
| Use a subscription bought on the website | Allowed if it is also sold in the app (3.1.3(b)), or if the app is a free companion to a paid web tool for "VoIP, Cloud Storage, Email Services, or Web Hosting" (3.1.3(f)) | [Allowed for any app](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en) |
| Mention buying on the website | No, except in the US store | Words yes, a direct link no (some regions differ) |
| Fee if sold in the app | [15%](https://developer.apple.com/app-store/small-business-program/) under $1M a year | [10% on subscriptions](https://android-developers.googleblog.com/2026/06/play-expanded-billing.html), plus a billing fee not yet announced for Canada |

- **Testing avoids the question.** The hosted plan isn't on sale yet, so test
  versions connect to servers people already have. It has to be settled by
  the public release, which comes when hosting opens.
- **On iPhone,** try the free companion rule first. A household's own
  hosted server is arguably web hosting, but that is a guess and Apple may
  disagree. The fallback is to sell the plan in the app too, at 15%: about
  $1.50 of a $10 month.
- **The supporter key must not show in the app.** Apple bans unlocking
  features with licence keys (3.1.1), and the Patron tier unlocks accent
  colours. Hide the key field, the yearly ask and every price or link to
  Pricing when the page runs inside the app.

### Accounts

- **Google:** a personal account made after 13 Nov 2023 needs
  [12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
  before release, then a review that usually takes up to 7 days.
- **Google, finance apps:** "financial products and services" need an
  [organization account](https://support.google.com/googleplay/android-developer/answer/13634885?hl=en)
  with a D-U-N-S number. The examples are banking, loans, trading and funds.
  Budgeting isn't named, but the
  [declaration form](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en)
  lists "Stock trading and portfolio management". My reading is that a tracker
  that moves no money can use a personal account. **Decided 31 Dec 2026: a
  personal account** (Kristian, after reading the rules). Google could still
  disagree when it reviews the app.
- **Apple, finance apps:** apps for "money management should be submitted by
  the financial institution performing such services" (3.2.1(viii)). My
  reading is that this targets apps that handle real money. It remains a risk.
- **Your name is public.** Apple shows an individual's
  [legal name as the seller](https://developer.apple.com/help/account/membership/program-enrollment/),
  and a sole proprietor must join as an individual. Google shows your
  [legal name and country, and your full address if you sell through Play](https://support.google.com/googleplay/android-developer/answer/13628312?hl=en-IN).
- **Offer it in Canada and the US only at first.** Selling in the EU as a
  trader puts an
  [address, phone and email](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
  on the store page.

### Gaps in today's app

| Gap | Why it matters |
| --- | --- |
| Nobody can delete their own account (done, 2.42.0; the web page is on openenvelopes.ca) | Both stores want deletion in the app if it can create accounts (Apple 5.1.1(v), [Google](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)). Google also wants a web link for it |
| The assistant sends budget data to an AI provider (done, 2.64.0: it names the service and asks first, and a flag under each answer reports it) | Apple wants clear disclosure and explicit permission first (5.1.2(i)). Google wants a way to [report a bad answer](https://support.google.com/googleplay/android-developer/answer/13985936?hl=en). |
| Backup copies are saved with a browser download link (`deviceCopies.js`) | Probably does nothing in a web view, so the app has to do the saving |
| The service worker | An Apple engineer says iPhone web views have [no supported way](https://developer.apple.com/forums/thread/773539) to use one. The app's own offline screen replaces it |
| Servers on older versions | They lack the new sign-in. The app must say "update your server" |

## Licences

**AGPL-3.0: not a blocker.** Apple's standard terms forbid
[redistributing or changing an app](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/),
which clashes with the GPL family's ban on
[further restrictions](https://www.fsf.org/blogs/licensing/more-about-the-app-store-gpl-enforcement).
It doesn't bite here, for two reasons:

- The store app is new code in its own folder, under a licence of its own.
  The AGPL front end stays on the server.
- You hold the copyright, so you can license your own code to the stores on
  other terms. The git history shows only you and Claude as authors.

If AGPL code ever goes inside the app, add a written app store permission
while you are still the only owner. Nextcloud publishes
[a statement like that](https://github.com/nextcloud/ios/blob/master/COPYING.iOS).

**MUI X: probably covered, so ask.** MUI X stays on the server and isn't in
the store app. The [licence](https://mui.com/legal/mui-x-eula/) says
interfaces of one product aren't separate applications for that reason alone,
but doesn't mention mobile apps. Add one question to support request 41544:
does a store app that shows the same web app fall under our Single App licence?

This is my reading, not legal advice.

## Phases

The build times are guesses at my own working time, test runs included.

| Phase | What | Build | Waiting on |
| --- | --- | --- | --- |
| **0. Trial** | A bare app on your Fold that opens two addresses (dev and a Tailscale one), signs in through the browser window and keeps the session. Check live updates, backups, file upload and the inner screen | 1 to 2 hours | You, to try it |
| **1. Server side** | The app sign-in, hiding prices and the supporter key inside the app, deleting your own account, the assistant's permission and report button, demo mode. Useful on the web too | 3 to 5 hours | Your review: it touches auth |
| **2. The app** | The `store-app/` folder: budgets list, app lock, offline screen, saving files, icons | 2 to 4 hours | |
| **3. Android** | Developer account, store page, privacy policy, closed test with 12 beta people; public release when hosting opens | 1 hour | At least 14 days of testing, then up to about 7 for review |
| **4. iPhone** | Apple account, TestFlight, store page, review | 1 to 2 hours | Apple's review, with a rejection or two likely |
| **5. In-app purchase** | Only if Apple insists on it for the hosted plan | 2 to 4 hours if needed | Apple's answer |

**Stop after phase 0** if the browser sign-in can't hand its session to the
web view on both systems. Then the choice is separate native apps or staying
on the web.

### Phase 0's result (21 Dec 2026)

Kristian tried the trial app on the Fold's inner screen against the dev site
(v2.40.5): it "works e2e", signed in through the browser and back in the app.
So the approach holds on Android. Not reported either way: staying signed in
after closing the app, live updates, the keyboard, folding, file upload and a
second address. Phase 2 checks them. iPhone is untested.

Feedback: the strip at the top with the address and **Change** has to go, and
the app didn't look great. For phase 2:

- **No strip.** The budget fills the screen, and the area behind the phone's
  status bar takes the colour of the budget's own top bar.
- **Changing the address** moves to **Switch budget** in the account menu (top
  right), shown only inside the app. The same link is on the sign-in screen
  and on the app's "can't reach your budget" screen, since the menu can't be
  reached from those.
- **The Open Envelopes icon and opening screen** instead of Expo's.

**Where the code lives** (Kristian's question, 21 Dec 2026): a folder here,
`store-app/`, not a repository of its own.

- It has its own `package.json`, tests and MIT `LICENSE`, and the README says
  which licence covers what. No AGPL code is copied into it.
- The server images don't include it: each one copies named files or its own
  folder. Its Android build is a workflow of its own that runs only when
  `store-app/` changes.
- `deploy.yml` redeploys on every push to `dev`, so a push that changes only
  `store-app/` should be left out (`paths-ignore`).
- The store signing keys and passwords never go in the repository, which may
  become public. They stay in GitHub's secrets or outside it.

The order changes: phase 2 comes before the rest of phase 1. Account deletion
is PR 342. What is left of phase 1 (demo mode, the assistant's permission and
report button, hiding prices) is needed for the store review, not for testers.

Phase 3's closed test fits just after the friends-and-family beta starts. It needs 12
people with Android phones, which is more than the beta has. They are to come
from friends and family, from swaps with other developers, and from the post
in Aspire's subreddit when hosting opens (Kristian, 31 Dec 2026).

## Costs

| Item | Cost | When |
| --- | --- | --- |
| Google Play account | [US$25](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) once | Phase 3 |
| Apple Developer Program | [US$99](https://developer.apple.com/help/account/membership/program-enrollment/) a year | Phase 4. Lapsing normally removes the app from sale (from memory, not checked) |
| Expo builds | [Free](https://expo.dev/pricing) for 15 Android and 15 iPhone builds a month, then US$1 and US$2 each | From phase 0 |
| An iPhone to test on | About $200 to $300 CAD used (guess), or borrow one | Phase 4 |
| Demo server | Nothing extra on the planned OVHcloud server, or a few dollars a month before that (guess) | Phase 3 |
| Store fees | None while nothing is sold in the app | Phase 5 |

The first year is about **US$124** plus an iPhone if you need one. After that
it is US$99 a year.

## Decisions for you

1. **The phase 0 trial:** decided 21 Dec 2026, go ahead.
2. **Android first, or both together?** Decided 21 Dec 2026: Android first.
3. **Your legal name on both store pages:** decided 21 Dec 2026, fine.
4. **How should iPhone users pay for the hosted plan?** Recommended:
   the website only, with nothing about buying in the app. Add in-app
   purchase if Apple refuses.
5. **Which licence for the store app's own code?** Recommended: MIT, for
   the `store-app/` folder only. It is a thin shell, and MIT has no conflict
   with the stores.

## How this was checked

- Read in this repository: `AGENTS.md`, the status board, the monetization,
  website and Tailscale plans, the auth guide, the web app manifest, and the
  passkey, backup-copy and service worker code.
- Apple's guidelines were read as published. The Google, MUI and Apple terms
  pages were read through a summarising tool, so check the exact wording
  before relying on it.
- The phase 0 trial was run on a Fold (21 Dec 2026, above). Nothing has been
  run on an iPhone: what is said about it comes from documentation.
- Google's rule for apps installed outside Play is changing too:
  [developer verification](https://developer.android.com/developer-verification)
  goes worldwide in 2027. It matters only if we also offer a direct download.
