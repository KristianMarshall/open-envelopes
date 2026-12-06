# Starter budget and getting started

**Status: shipped in v2.31.0 (27 Nov 2026).** A click on a truly empty install is still to check by hand.

**Since then:** the checklist's links became guided tours ([getting-started-tour.md](getting-started-tour.md)).

**Since then (round 2):** the starter accounts are gone (the accounts step is "Add your first account"); the starter envelopes stay. See [getting-started-round-2.md](../plans/getting-started-round-2.md).

**Since then:** once the four steps are done the checklist no longer just
goes away. It opens to say "You're set up", folds the setup steps into one
line and lists optional next steps (transactions, net worth, investments,
inviting someone, installing the app, automatic updates), each of which the
household can skip; the button stays while one is left. See
[Getting started: "You're set up" and optional next steps](getting-started-next-steps.md).

## The problem

A new install opens on an empty Dashboard: only Available to Budget and
Account Transfer, no accounts, no groups of your own. Nothing says where to
start; the steps are in the user guide ("First steps"), which a new user
hasn't read. The registration screen's last step even says "Your budget
opens, empty and ready for your accounts and envelopes."

## Decisions (with the user, 27 Nov 2026)

- **Where:** a "?" button in the top bar opens a small getting-started
  checklist that stays open while the user moves from page to page. It opens
  by itself the first time the budget is opened while not set up.
- **Starter envelopes** are offered inside the checklist's envelope step.
  Nothing is added to the database unless the user asks, so the assistant's
  "Set up my budget" doesn't start on top of envelopes the user doesn't want.
- **Starter accounts** are offered the same way in the accounts step: three
  budget accounts (not Portfolio ones) at $0, to rename and give balances.
- **Amounts:** the starter envelopes are $0; the user fills them in. "To
  Allocate in Budget" then shows their whole income still to place.
- **Emojis** start every starter account's and envelope's name (plain text in
  the name, easy to remove).
- **The "?" goes away once set up**, until there are more help docs. An
  in-app user guide is its own later task (not everyone sets up the
  assistant, so the checklist can't lean on it).
- **Checklist:** its steps tick themselves off from the data.
- **Order** (changed with the user the same day): accounts, pay, envelopes,
  Got Paid. The pay sets what there is to budget ("To Allocate in Budget"),
  which the envelopes' amounts then count down.

## What the user sees

### The "?" button

A "?" icon button (`HelpOutlineOutlined`, "Getting started") in the top bar, beside
the assistant's button, while the budget isn't set up. A small dot on it
(like the update notice's) says steps are left. A click opens or closes the
checklist.

The first time the app opens with steps left, the checklist opens by itself
(once per device: `localStorage`), so a new user sees it on landing.

### The checklist

A popover under the "?" (MUI `Popper`, non-modal: the page stays usable
under it, and it doesn't close on a click elsewhere), about 360px wide, so it
stays open while the user follows its links from page to page. It closes with
its own close button or the "?". On a phone (below 600px) it would cover the
page, so following one of its links closes it there; the "?" opens it again.

Title "Getting started", "2 of 4 done", then four steps. Each is ticked when
the data says it is done, and the step not done yet that comes first is open,
with its line of text and its button:

1. **Add your accounts.** "Add each bank account and card with today's
   balance." Buttons:
   - **Add starter accounts** (the main one): adds 💳 Spending, 💰 Savings and
     📈 Investing at $0, starting today, then opens Settings > Accounts, where
     the step's text says to type each one's balance today in Starting
     Balance (that money goes to Available to Budget) and rename or delete
     them.
   - **Add my own**: opens Settings > Accounts.

   Done when a budget account exists.
2. **Set your pay.** "Your average paycheque and how often it comes, in
   Budget Config's sidebar." No button: the link under the title opens it. Done when Available
   to Budget has a budget.

3. **Set up your envelopes.** "Envelopes are where your money goes. Start
   from a list to edit, or build your own." Buttons:
   - **Add starter envelopes** (the main one): adds the set below in one go,
     then opens Budget Config to rename, hide, delete and give them amounts.
   - **Set up with the assistant**, only when the assistant is on: opens the
     panel with "Set up my budget" (the existing setup guide, which reads your
     statements and builds envelopes from your spending).
   - **Start from scratch**: opens Budget Config.

   Done when an envelope of your own exists.

4. **Fill your envelopes.** "Got Paid on Envelope Transfer moves your pay into
   every envelope." No button: the link under the title opens it. Done when a Got Paid
   transfer exists (`catTranAutoTran`).

Under every step's title, done or not, a grey link says where it is done and
goes there: Settings › Accounts, Settings › Budget Config (pay and envelopes)
and Envelope Transfer (added after the first try, 28 Nov 2026).

After the first try (28 Nov 2026) the checklist covered Budget Config's pay
fields on the desktop, so moving to another page, by its links or the menu,
now shrinks an open checklist to a one-line bar under the "?" ("Getting
started · 1 of 4"); a click on the bar opens it again, and the bar flashes
when a step ticks off. On a phone it closes instead.

The bar still jumped and flashed on every page change, so from v2.32.3 (29
Nov 2026) the "?" and the bar are gone: the checklist opens from a button in
the bottom-right corner ("Getting started · 1 of 4"; round with the steps
left as a badge on a phone), growing out of it. In the corner it covers
little, so it stays open while moving between pages and the user closes it;
on a phone following a link or changing page still closes it. The button
pulses when a step ticks off, sits left of the assistant's drawer, and on a phone
adds room at the end of the page so a grid's paging scrolls clear of it. Budget
Config's docked pay panel went back to the top. The rest of this doc says
"?" where the button is meant now.

Also from that try: the starter sets ticked their steps off at $0, so the
accounts step is now done once an account has money in it (`hasBalance`) and
the envelopes step once an envelope has an amount (`hasBudgets`); until then
the step says what's left in place of the info note above the steps, which
is gone. "Hide this" asks first and says Settings › Display and updates has
"Show it again".

When the fourth is ticked the checklist says "You're set up" with a Done
button, and the "?" goes away for good (it hides whenever every step is done).
A "Hide this" link at the bottom does the same for someone who set things up
differently (`localStorage`, this device).

The registration screen's last step becomes "Your budget opens with a short
checklist to get you started."

### The starter envelopes

From the assistant's setup guide's groups, trimmed to what most households
use. Every one is $0 and Monthly, except Yearly Bills (Yearly). Groups keep
plain names:

| Group                 | Envelopes                                      |
| --------------------- | ---------------------------------------------- |
| Housing               | 🏠 Rent or Mortgage, 💡 Utilities, 🌐 Internet |
| Transportation        | ⛽ Gas, 🚗 Car Insurance, 🚌 Transit           |
| Everyday              | 🛒 Groceries, 🍽️ Eating Out, 🧻 Household      |
| Bills & Subscriptions | 📱 Phone, 📺 Streaming                         |
| Irregular             | 🎁 Gifts, 📅 Yearly Bills                      |
| Savings Goals         | 🛟 Emergency Fund, ✈️ Vacation                 |

### The starter accounts

💳 Spending, 💰 Savings and 📈 Investing: budget accounts, $0 starting
balance, start date today (the browser's date, as the account routes take
it), not hidden, in Net Worth as a new account is.

## API

- `GET /api/setup-progress` -> `{ hasAccount, hasEnvelopes, hasPay,
  hasGotPaid }`, four `EXISTS` queries, read by the main layout loader
  (`Layout/index.js`, beside `updates` and `hasInvestments`). That loader runs
  again after every save and SSE burst, so the steps tick off as the user
  works, on any page. `hasEnvelopes` reuses `hasOwnEnvelopes()`.
- `POST /api/category/starter` (no body) adds the groups and envelopes in one
  `transactionWrapper`, with `tableInsert` on its connection (SSE events go
  out after the commit), each envelope through `categoryFromBody`. Refused
  with 400 ("The budget already has envelopes.") when `hasOwnEnvelopes()`,
  checked inside the transaction. Answers `{ groups, envelopes }` (the rows
  as saved, with IDs) for the undo step.
- `POST /api/account/starter` (`{ today }`) adds the three accounts the way
  `POST /api/account` does (each with its start transaction), all in one
  transaction. Refused with 400 ("The budget already has accounts.") when a
  budget account exists. Answers the accounts as saved.
- Both lists live in `eb-backend/utils/starterBudget.js` (pure: a constant and
  a function that turns it into rows, given the frequency IDs), unit-tested.

## Emojis in the database

Tables are made with the server's default character set. Checked on 27 Nov
2026 (read-only): the dev database (MariaDB 12.0.2) is `utf8mb4` throughout
(`utf8mb4_uca1400_ai_ci`), every table and the name columns, so emojis fit,
and the e2e database (also 12.0.2) is the same. Prod wasn't checked (real
data): before shipping, the user runs `SHOW CREATE TABLE category;` and
`SHOW CREATE TABLE account;` there. If either isn't `utf8mb4`, a migration
converts the tables first (`ALTER TABLE ... CONVERT TO CHARACTER SET
utf8mb4`), as its own reviewed phase. An e2e interaction test saves a name
with an emoji and reads it back.

## Undo

The starter accounts are one step on the `account` resource, a `create` with
three entries (as Got Paid records several rows: `recordAdd`). The envelopes
are one step: a `starter` kind on the `category` resource
(`Undo/resources/category.js`): undo deletes the envelopes, then the groups
(`removeRows`, then the `catGroup` resource's delete), redo restores both
under their old IDs (both POSTs take an old ID already). `touches` lists every
envelope and group, so another tab's change to one drops the step. "Undo add
starter envelopes."

## Frontend pieces

- `Components/Topbar/GettingStartedButton.jsx`: the "?", the dot, the
  first-open rule, and the popper's open state. The state lives in the
  `MainLayout` tree, so it survives moving between pages.
- `Components/GettingStarted/GettingStarted.jsx`: the checklist, with
  `gettingStartedSteps.js` (pure: which steps are done, which one is open,
  whether the "?" shows) and its unit tests.
- Opening the assistant with a prompt: the panel's composer is filled the way
  a suggestion click fills it (to check how `AssistantHost` can be asked to
  open with one; if it can't without a new layer, the step's button only
  opens the panel, whose empty chat already shows "Set up my budget" first).

## Tests

- Unit: `starterBudget.js` (rows, frequencies, no built-in group, every
  name starting with an emoji),
  `gettingStartedSteps.js`, the undo kind.
- Backend: `POST /api/category/starter` and `POST /api/account/starter` with
  a fake `db/db.js` (as
  `portfolioActivities.test.js` does): the inserts, one transaction, the
  refusal.
- API (`specs/api.spec.js`): `GET /api/setup-progress` on the seed, and the
  starter POST refused with 400 (the seed has envelopes; API tests must not
  insert); the same for the accounts.
- Page: the e2e seed is a set-up budget, so the "?" never shows on its own.
  Tests answer `/api/setup-progress` with an unfinished budget's answer
  (`page.route`) to check: the checklist opens by itself once, stays open
  across a page change on desktop and closes on a phone, its buttons, and its
  screenshot on cover, inner and desktop. The click on Add starter envelopes
  is answered the same way. The real insert is covered by the backend test; a
  click on a truly empty install (a fresh self-hosted stack) is the one thing
  to check by hand.

## Docs

`docs/user/guide.md` "First steps" (the "?" and its checklist; copy it to the
backend's `Assistant/guides/user-guide.md`), AGENTS.md (a short "Getting
started" section), and a new `docs/user/images/` screenshot for the user to
take.

## Effort

About 2.75 days (plus a charset migration if prod needs one):

| Phase                                                          | Effort   |
| -------------------------------------------------------------- | -------- |
| 1. Backend lists, progress and both starter routes, tests               | 0.75 day |
| 2. "?" button, checklist popover, undo kind, registration text   | 1.25 day |
| 3. E2E tests and screenshots, guide and AGENTS.md                | 0.5 day  |
| Review, full suite                                               | 0.25 day |

One Opus subagent on `feature/starter-budget` (it crosses the API, undo, the
top bar and the assistant panel), a commit per phase.

## Out of scope

- The user guide in the app (a Help page; needs a markdown renderer, a new
  dependency, and its screenshots bundled): a later task. The "?" could then
  stay as a help menu once set up.
- An assistant tool for the starter set (the assistant builds envelopes from
  statements, which is better).
- A Portfolio investment account in the starter set (📈 Investing is a budget
  account; a Portfolio account is added when holdings are tracked).
- Example amounts, other countries' sets, or choosing which envelopes to add
  before adding them (delete or hide afterwards).
