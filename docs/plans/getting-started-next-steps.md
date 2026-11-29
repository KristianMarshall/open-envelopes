# Getting started: "You're set up" and optional next steps

**Status: plan, not built (29 Nov 2026).** Follows the getting-started button in the corner ([starter budget](../features/starter-budget.md), v2.32.3).

## The problem

Once the fourth step (Got Paid) ticks off, the checklist says "You're set up"
only if it happens to be open, and the button then disappears for good.
There is no moment that says the budget is ready, and nothing points to what
most people do next: put in their transactions, and, for some, track their
net worth or investments.

## What changes

### 1. The moment it's done

When the last of the four steps ticks off, the checklist opens by itself, once
per device and on a phone too. This is the moment to celebrate, and the user
has just finished Got Paid. It shows:

- **"You're set up 🎉"** with one line: "Your envelopes are filled. Here's what
  people usually do next."
- **The four setup steps**, folded into one line, "Setup · 4 of 4 done", that
  opens to show them.
- **Next steps**, the optional ones below, in the same `Stepper` style. The
  first one not done or skipped is open, with its text and buttons.
- **Done for now**, a button that closes it. The button in the corner stays
  while a next step is left.

### 2. The next steps

Each step has a link to where it's done, ticks itself off from the data like
the setup steps, and has **Skip**. A skipped step greys out, reads "Skipped",
and has **Undo** beside it. It counts as finished for whether the button
shows.

| Step | Text | Buttons | Done when |
| --- | --- | --- | --- |
| **Add your transactions** | "Record what you spend, by hand or from a statement, so each envelope shows what's left." | **Open Transactions**; **Import with the assistant** (only with the assistant on: opens the panel) | a transaction that isn't an account's starting balance (`transaction` not in `account.startTransactionID`) |
| **Track your net worth** | "Add what you own and owe, each month, and see it over time." | **Open Net Worth** | a Net Worth entry (`netWorth`, manual or generated) |
| **Track your investments** | "Add an investment account and its trades; the Portfolio values them from daily prices." | **Add an investment account** (Settings › Accounts, where Investment is switched on) | an investment account that isn't deleted, with an activity (`portfolioActivity`) |

Transactions is first, since it's the step nearly everyone needs. The other
two are optional for most people, so Skip matters for those two.

### 3. The button

- While a setup step is left it reads as today: "Getting started · 2 of 4".
- Once setup is done it reads **"Next steps · 1 of 3"**: steps done or
  skipped, of 3. On a phone it's still round, with a badge for the next steps
  left.
- It goes away once every next step is done or skipped. Hide this still hides
  everything on this device, and Settings › Display and updates' **Show it
  again** brings it back and clears the skipped steps.

### 4. Who sees the next steps

Only a device where the checklist showed while setting up: its
`gettingStarted:opened` flag is set. A budget that was already set up before
this change (yours, the e2e seed, other installs updating) never gets a "Next
steps" button out of nowhere. See question 2.

## API

`GET /api/setup-progress` gains three fields, in the same single query:

- `hasTransactions`
- `hasNetWorth`
- `hasPortfolio`

Each one is read as in the table above. The main layout loader already reads
the endpoint after every save and SSE burst, so the steps tick off on their
own. There's no new endpoint and no migration.

## Code

- **`gettingStartedSteps.js` (pure, unit-tested):**
  - `NEXT_STEPS` beside `STEPS`, each with the field that ticks it off;
  - `gettingStartedSteps(progress, { skipped })` also answers the next steps, which phase it's in (`setup`, `next` or `finished`) and the button's text count;
  - `showsGettingStarted` and `opensByItself` cover the next phase and the once-per-device "you're set up" opening.
- **`gettingStartedFlags.js`:**
  - `gettingStarted:skipped` (a list of step IDs);
  - `gettingStarted:celebrated` (the "you're set up" opening has happened on this device);
  - both in `localStorage` with try/catch, as today. **Show it again** clears `hidden` and `skipped`.
- **`GettingStarted.jsx`:** the "You're set up" header, the folded setup line, and the next steps with Skip and Undo.
- **`GettingStartedFab.jsx`:** the label and badge for the next phase, and the opening when setup finishes.
- **Backend:**
  - `SetupProgress.queries.js` gets the three `EXISTS` checks;
  - a unit test of the answer's shape, if the module can be tested with the fake `db/db.js` the starter tests use.
- **Docs:** AGENTS.md's "Getting started", the user guide's "First steps" (and the assistant's copy), and `starter-budget.md`, which links here.

## Tests

- **Unit:** the phases, the counts with skipped steps, when the button shows, the once-only "you're set up" opening.
- **API (`specs/api.spec.js`):** the seed answers all three new fields as `true`. The seed needs a Net Worth entry and an investment account with an activity, and it has both.
- **Page (`specs/pages.spec.js`, `@getting-started`, progress answered with `page.route` as today):**
  - finishing the last setup step opens "You're set up";
  - the button reads "Next steps · 0 of 3";
  - Skip and Undo work;
  - skipping every step removes the button;
  - Show it again brings back the skipped steps;
  - a set-up budget on a device that never saw the checklist shows nothing.
- **Screenshots:** "You're set up" on cover, inner and desktop.

## Effort

About a day:

| Part | Time |
| --- | --- |
| Backend fields and their test | 1 hour |
| Steps module, flags and unit tests | 1.5 hours |
| Checklist and button | 2.5 hours |
| Page tests and screenshots | 2 hours |
| Docs and the guide | 0.5 hours |

## Open questions

1. **Which next steps?** The three above, or also others the app has:
   - "Invite someone to share the budget" (Settings › Users);
   - "Install the app on your phone";
   - "Turn on automatic updates and backups" (only on a self-hosted install with the updater).

   Recommended: the three above. The others can come later.
2. **Budgets set up before this change:** show the next steps only on devices where the checklist showed during setup (recommended), or to every budget with a next step left?
3. **Skipped steps:** per device in `localStorage`, like Hide this (recommended: no migration, and the same as today), or saved for the household in the database, so skipping on the phone also skips on the desktop?
4. **Opening by itself when setup finishes:** on every screen, the phone included (recommended, since it's the end of the setup), or only where it doesn't cover the page?
