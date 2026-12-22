# Getting started, round 3: tours you can steer

**Status: planned (8 Dec 2026), on `feature/getting-started-tour`; built (8 to 22 Dec 2026), in a pull request. Progress below ("Where it stands").**

## Where it stands (22 Dec 2026)

`dev` (v2.42.1) is merged in on `claude/project-thread-w76ntu`, which has a pull request into `dev` and replaces `feature/getting-started-tour`. An end-to-end review with a new install (desktop and phone) led to: three envelopes given amounts before Got Paid, a stop on what's left in Available to Budget, and a reason when a card's starting balance is below zero. The migrations are now 036 and 037. Left: re-recording the screenshots on the developer's machine.

## Where it stood (9 Dec 2026)

For picking up in a new session. Everything is on `feature/getting-started-tour` (pushed).

- **Done and merged:** piece C (Settings in two columns), the orchestrator's 3c and section 5 fixes, piece B (the chip in the top bar, the sample Portfolio's three accounts) and piece A phase 1 (section 1: the tour's button and list, pause and resume, Back across pages, breathers, the lighter backdrop, smooth scrolling, "Done ✓"). The usage limit stopped A and B before they reported; their work was checked in a cloud session: lint, unit tests and their e2e tags green with screenshots ignored.
- **Built after the merge, in the cloud session:** piece A phase 2 (section 2: the menu explained once, words for any device, each Settings section's purpose, the accounts and envelopes stops, the look around's Got Paid, the install popover at the bottom, the Portfolio set-up's three parts with `budgetAccounts`) and phase 3 (3a: the checklist opens after leaving the sample; 3b: "Setup steps ✓ 5 of 5" in the set-up checklist), plus a fix: a waiting stop done before it showed ("Done ✓") now moves on with Next. Lint and unit tests pass, and `@getting-started` passes with screenshots ignored.
- **Full suite in the cloud session (screenshots ignored):**
  - Everything else passed: 756 tests, the editing tests included. Two kinds of test were left out there: the login button tests (they raced the sign-in screen's autofill) and the MCP consent test (it closed its callback server before the container's Chromium asked it for a favicon). Both were test bugs, fixed afterwards in the tests (`signInWithButton` now waits for the autofill's `navigator.credentials.get`; the server closes once the page has left it); `@login` and `@mcp` then passed three runs in a row.
- **Left:** the developer's machine (below).
- **Screenshots are not current.** The cloud container's fonts differ from the developer's machine, so nothing there re-records screenshots; its runs use `--ignore-snapshots`. The nine `getting-started-demo-*` baselines (cover, inner, desktop) kept piece B's copy in the merge, without A's lighter backdrop. At the end, on the developer's machine: run the full suite, sort the failing screenshots with `tests/scripts/side-by-side.py`, re-record them (`yarn test:update`), then the version bump (2.43.0), the status board, and the merge into `dev`.
- **Screenshots that change on purpose** (to look at before re-recording): every `getting-started-tour*` and `getting-started-demo-*` (the lighter backdrop, new wording), `getting-started-set-up` (the new "Setup steps ✓ 5 of 5" row), and the install and Portfolio set-up stops.
- **Running the e2e tests in a cloud session:** start Docker with `dockerd` as a long-running background task (a `nohup` from an ordinary shell dies with it); the container's Chromium is older than the tests' Playwright, so use a local, uncommitted config that sets `launchOptions.executablePath: "/opt/pw-browsers/chromium"` on every project (`tests/playwright.cloud.config.js`, listed in `.git/info/exclude`); run the unit tests and e2e with `TZ=America/Toronto` (see KNOWN_ISSUES, "Tests"); the network needs `repo.yarnpkg.com` allowed for Yarn 4.


Your second full test of round 2 (v2.42.0) went well: the welcome, the account
set-up and the Portfolio demo work. What's left is mostly about **control** (go back,
see how long a tour is, pause and look around), **seeing what just happened**
(a lighter backdrop, the table after Got Paid or the examples), and **wording**.
The rule from round 2 still applies: if it's hard to use, no one will use it.

Your notes, grouped by the part of the app they touch. Each says what we change and why.

## 1. The tour engine (`tour.js`, `TourStyles.jsx`, a new `TourPanel.jsx`)

**1a. A tour you can see and steer.** Today a tour is a row of popovers: Back across
pages breaks it (the stop's element is on the other page, so the tour ends), and
closing it gives no way back. Instead:

- Each stop knows its page. Back, or a jump, goes to that page first, then shows the stop.
- While a tour runs, the getting-started button becomes the **tour's button**:
  "Tour · 3 of 9". It opens a list of the tour's parts, one per page (Dashboard,
  Transactions, Envelope Transfer, ...), with a tick on the parts seen. Tap a part to
  jump to it.
- The popover's × **pauses** the tour instead of ending it. The button stays and
  says "Resume tour". The list has End tour.
- **A breather at the end of each page:** the last stop on a page says "Have a look
  around. When you're ready, Next: Transactions", and the tour pauses. The button
  offers "Next: Transactions". So a user explores at their own pace before moving on.

This is the biggest piece. It changes how a tour ends, so `onDone`, the checklist
reopening after a tour, and the e2e tests that close tours all follow.

**1b. No Next where we want a tap.** A stop that asks the user to tap a link (the
menu, a Settings section) shows only Back, not Next, so they tap the real thing and
learn where it is. Keyboard users still reach the highlighted link with Tab.

**1c. A lighter backdrop.** Overlay opacity goes from 0.6 to about 0.35. The page
stays readable, and the highlighted part still stands out (its outline and pulse
already mark it).

**1d. Smooth scrolling.** driver.js scrolls with `scrollIntoView({ block: "center" })`,
which jumps. It becomes `behavior: "smooth"` unless reduced motion is on. This is
the Net Worth "Month by month" → "Entries" jump.

**1e. A waiting stop that's already done.** Re-running the pay tour after the pay is
set skips straight past "Your turn". Instead, a waiting stop whose condition already
holds shows "Done ✓" in place of "Your turn" and waits for Next.

## 2. The tours' content (`tours.js`)

**2a. Big picture first.** The look around starts with the Dashboard as a whole
("Every envelope, what's left in each this month") before pointing at one row. The
same rule applies to the other pages: the page or table first, then a column or row.

**2b. Got Paid in the look around.** "Go on, tap it" becomes a waiting stop. Once the
rows are in, the next stop highlights the table: "Each new row is an envelope getting
its share." The lighter backdrop (1c) helps too.

**2c. After the examples.** Adding the starter envelopes is followed by a stop on the
whole Budget Config table: "Here's what came in: groups and envelopes, all at $0."
To Allocate comes after that.

**2d. The menu, said once.** "Every page is in the menu on the left" shows on a
browser's first menu stop only (remembered in `localStorage`). After that a stop just
says "Tap Net Worth." No stop describes an icon ("the gear", "the stacked bars"):
they can see it, and the highlight shows which.

**2e. Settings sections say why.** "Settings has a list of its own. Tap Accounts,
under Budget." becomes "In Settings, choose Accounts to manage your accounts."
Each section gets its own purpose: Budget Config "to set your pay and envelopes",
Display and updates "to pick your colours", and so on.

**2f. Accounts' last stop.** "Your first account is in, and its money is waiting in
the **Available to Budget** envelope, ready to give out. Add the others the same way,
whenever you like."

**2g. The Portfolio set-up, all the way.**

- Before the waiting stop, a stop on the Investment column: "Tick Investment first.
  An account's kind can't change once it's saved."
- If a plain account appears while that stop waits, the popover says so and how to
  take it back: Undo, or Delete on its row.
- After the account is in: "Your investment account added **Portfolio** to the menu.
  Tap it to set it up."
- Then, on the Portfolio: add the first activity (a deposit, then a buy) as a waiting
  stop.
- Then a choice: "Link an envelope?" shows the funding envelope (money set aside in
  the budget for investing, and how a deposit draws on it), or "I'm done for now".

**2h. The look around's last stop.** "That's the tour! Feel free to explore: tap
anything, nothing is saved. When you're ready, **Leave** (at the top) takes you to
your own budget, and Getting started walks you through it."

**2i. Install.** Chrome's own install box covers our popover (top centre). The
popover moves out from under it: bottom centre on desktop, saying "Choose Install in
Chrome's box above".

## 3. The checklist (`GettingStartedFab.jsx`, `GettingStarted.jsx`)

**3a. Open after leaving the sample.** Leave (the banner), and Maybe later after the
Net Worth or Portfolio demo, reload into your budget with the checklist **open**. It
grows out of the button so the eye follows it. A one-time `sessionStorage` value,
like the tour after a reload, carries it over the reload.

**3b. The setup steps stay reachable.** Once setup is done the checklist shows the
optional steps. Above them, a collapsed "Setup steps ✓ 5 of 5" row opens the five
steps again, each with its Show me, for a refresher.

**3c. Picking a colour ticks "Make it yours".** It doesn't today: the colour is
saved (`MainLayout`'s `saveThemeChoices`), but the main loader isn't read again, so
the checklist still sees no colour. Fix: revalidate after the save. The step then
ticks with the same animation as crossing it off by hand.

## 4. The sample budget (`SampleBudget/`, `Topbar`, `MainLayout`)

**4a. The banner moves into the top bar.** A chip in the top bar ("Sample budget ·
Leave") replaces the strip above the page. The pages keep their own layout, and the
full-height tables lose their `--sample-banner` adjustment, which removes code.
On a phone the chip is shorter ("Sample · Leave") so it fits next to the logo at 360px.

**4b. A fuller sample Portfolio.** Re-record `portfolio.json`
(`eb-backend/scripts/samplePortfolio.js`) with three accounts:

- a TFSA with XEQT and VFV, as now;
- an RRSP with a bond ETF and two stocks;
- a non-registered account with two or three stocks.

The prices stay made up (smooth curves), and every symbol is Canadian-listed, so all
values are in CAD. The sample engine answers `portfolio/holding-history` per account
today only because there's one account. It has to filter by account (and answer "all")
like the backend does. The demo's text then says "three accounts".

## 5. Small UI fixes, outside getting started

- **The new-version snackbar's Reload** becomes a real button: outlined in white on the
  filled blue alert, so it doesn't blend in (`AppUpdateSnackbar.jsx`).
- **Settings uses a wide screen.** Display and updates is a 30rem column on a
  2000px screen. From the page's `lg` up, it lays out in two columns: Colours on the
  left; the light or dark choice, Updates and Getting started on the right. Phones
  are unchanged. The other form sections (Assistant, Backups, Users and passkeys,
  ...) do the same where they have separate blocks (decided: every form section).
- **Settings > Accounts' row buttons say what they do.** The Net Worth link and Funding
  envelope icons get tooltips (they have labels, not tooltips).

## Not in this round

- **Changing an account's kind after it's saved** (budget ↔ investment). They are two
  tables, with transactions on one side and a ledger on the other. 2g stops the
  mistake instead. It goes in `KNOWN_ISSUES.md` as a limitation.

## Pieces, agents and effort

Files never overlap between agents.

| Piece | What | Agent | Effort |
| ----- | ---- | ----- | ------ |
| A | 1 (engine and tour panel), then 2 (content), then 3a–3b (checklist), one phase each. One agent because 1 changes the stop format that 2 and 3 use, and the button that 3 changes | Opus | about 2.5 days |
| B | 4a (banner into the top bar), then 4b (the sample Portfolio) | Sonnet, with the current top bar as the look to keep | about 1 day |
| C | Settings' two columns (5), every form section | Sonnet | about 1 day |
| — | 3c, the snackbar button and the Accounts tooltips | me, while they run | about an hour |
| — | Review, merge, the full suite, screenshots | me | about half a day |

About 3 days end to end, with A as the long pole.

## Tests

- **Unit** (`tours.test.js`): each stop's page; no Next on link stops; the menu
  sentence once; the new stops.
- **e2e** (`@getting-started`):
  - Back across a page.
  - Pause and resume from the button.
  - Jump from the list.
  - The checklist open after Leave and after Maybe later.
  - The colour tick.
  - The setup steps in the next phase.
  - The Portfolio set-up's activity stop.
  - The banner chip at 360px.
- **Screenshots:** the top bar (every page in the sample), Display and updates on
  desktop, and the tour popovers (the lighter backdrop changes every tour screenshot).

## Decided (8 Dec 2026)

1. **The full tour button and list (1a):** pause on ×, a list of parts to jump to, and a breather between pages.
2. **The sample banner becomes a chip in the top bar (4a).**
3. **Settings' wide layout covers every form section (5),** not just Display and updates.
4. **Device-neutral verbs:** the tours say "choose", "select" or "open", never "tap" or "click", the default in today's style guides (Microsoft's, Google's). A screen's width doesn't tell touch from mouse (the Fold's inner screen is touch at a desktop layout), so we don't switch words by device. Keys stay named where they matter ("press Enter", "press Tab").
