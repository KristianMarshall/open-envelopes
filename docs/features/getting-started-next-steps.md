# Getting started: "You're set up" and optional next steps

**Status: built (30 Nov 2026, v2.33.0).** The open questions were answered the same day (below). It follows the getting-started button in the corner ([starter budget](../features/starter-budget.md), v2.32.3).

**Since then:** the checklist's links became guided tours ([getting-started-tour.md](../plans/getting-started-tour.md)).

## The problem

Once the fourth step (Got Paid) ticks off, the checklist says "You're set up"
only if it happens to be open, and the button then disappears for good.
There is no moment that says the budget is ready, and nothing points to what
people usually do next.

## Decisions (29 Nov 2026)

- **Six next steps:**
  - transactions, net worth and investments;
  - invite someone, install the app, and automatic updates, the last only on an install whose updater reports.
- **Every budget sees them:** any budget with a next step left gets the button, including budgets set up before this change and the user's own.
- **Skipped steps are the household's:** they're saved in the database, so skipping on the phone also skips on the desktop and for every member. Hide this stays per device, as today (made per user in v2.33.1, below).
- **"You're set up" opens by itself on every screen,** the phone included, at the moment setup finishes.

## What changes

### 1. The moment it's done

When the last of the four setup steps ticks off while the app is open, the
checklist opens by itself, on a phone too: the user has just finished Got
Paid. A budget that was already set up never gets this pop-up. Its button
just appears with the optional steps. The checklist shows:

- **"You're set up 🎉"** with one line: "Your envelopes are filled. Here's what
  people usually do next."
- **The four setup steps**, folded into one line, "Setup · 4 of 4 done", that
  opens to show them.
- **Optional steps** in the same `Stepper` style. The first one not done or
  skipped is open, with its text and buttons. They can be done in any order,
  so a click on any step's title opens it (added after the first build, at
  the user's request, with Install the app moved up to second).
- **Done for now**, a button that closes it. The button in the corner stays
  while a next step is left.

### 2. The next steps

Each step ticks itself off from the data and has **Skip**. A skipped step
greys out and reads "Skipped"; opened, it has **Undo skip**. Skipping or undoing changes it
for the whole household at once (other open tabs follow through the event
stream).

| Step | Text | Buttons | Done when | Shown |
| --- | --- | --- | --- | --- |
| **Add your transactions** | "Record what you spend, by hand or from a statement, so each envelope shows what's left." | **Open Transactions**; **Import with the assistant** (assistant on: opens the panel) | a transaction that isn't an account's starting balance | always |
| **Install the app** | "Add it to your phone's home screen and desktop, so it opens like an app." On a browser that offers it, an **Install** button (`beforeinstallprompt`); otherwise a line on where the browser keeps it ("Install app" or "Add to Home screen" in its menu). | **Install** (when offered) | the app has run installed on any device (below) | always |
| **Track your net worth** | "Add what you own and owe each month, and see it over time." | **Open Net Worth** | a Net Worth entry (manual or generated) | always |
| **Track your investments** | "Add an investment account and its trades; the Portfolio values them from daily prices." | **Add an investment account** (Settings › Accounts) | an investment account that isn't deleted, with an activity | always |
| **Invite someone** | "Share the budget with someone in your household; they get their own passkey." | **Open Users** (Settings › Users and passkeys) | more than one user | always |
| **Turn on automatic updates** | "New versions install overnight, after a backup, and roll back if they don't start." | **Open Display and updates** | `autoUpdate.enabled` | only while the updater reports (`updates.autoUpdate` isn't null) |

### 3. The button

- While a setup step is left it reads as today: "Getting started · 2 of 4".
- Once setup is done it reads **"Optional steps · 1 of 5"** (the user's wording: they are optional, unlike setup): the steps done or skipped, of the steps shown. On a phone it stays round, with a badge for the steps left.
- It goes away once every shown next step is done or skipped.

### 4. Hiding and bringing back

- **Hide this** (per device, as today; per user since v2.33.1, below) hides the button and the checklist on this device.
- **Show it again** in Settings › Display and updates now shows while the checklist is hidden here, or while a next step is skipped and none is left. It:
  - un-hides the checklist on this device;
  - clears the household's skipped steps, after saying so ("Skipped steps come back for everyone in the household").

## Storage and API

**Migration 030** (`schemaVersion` 31, also in `setupDatabase.sql`) adds two columns to `appSettings`, the install's one-row settings:

- `setupSkipped`: a comma list of step IDs, null for none.
- `appInstalledAt`: a datetime, null until the app first runs installed.

**Routes:**

- **`GET /api/setup-progress`** also answers:
  - `hasTransactions`, `hasNetWorth`, `hasPortfolio` and `hasHousehold`, from the same single query (`EXISTS` checks, and a user count above 1);
  - `appInstalled` (`appInstalledAt` is set);
  - `skipped`, the list of step IDs.
- **`PATCH /api/setup-progress`** takes one of:
  - `{ step, skipped }`, where `step` is one of the six IDs (400 otherwise) and `skipped` is a boolean. It adds or removes that one step, so two members skipping different steps at the same moment don't overwrite each other.
  - `{ skipped: [] }`, which clears all of them (Show it again).

  It writes through `tableUpdate`, so other tabs get an SSE event and revalidate.
- **`POST /api/setup-progress/installed`** (no body) sets `appInstalledAt` if it's null. The page sends it once per load while it runs installed (`matchMedia("(display-mode: standalone)")`) and `appInstalled` is false.

## Code

- **`gettingStartedSteps.js` (pure, unit-tested):**
  - `NEXT_STEPS` beside `STEPS`;
  - `gettingStartedSteps(progress, updates)` answers the phase (`setup`, `next` or `finished`), the next steps shown (the updates one only while the updater reports) with `done` and `skipped`, and the button's count;
  - `showsGettingStarted` covers the next phase.
- **`GettingStarted.jsx`:**
  - the "You're set up" header and the folded setup line;
  - the next steps with Skip and Undo;
  - the Install button, which keeps the `beforeinstallprompt` event in a small module, `installPrompt.js`, since the event fires once, early, before the checklist exists.
- **`GettingStartedFab.jsx`:**
  - the "Optional steps" label and badge;
  - opening by itself when the phase changes from `setup` to `next` during this page's life;
  - the `installed` POST.
- **Settings › Display and updates' `GettingStartedSection.jsx`:** the broader "Show it again".
- **Backend:**
  - `SetupProgress.queries.js` gets the new fields, plus `setupSkippedFromBody` with the step list;
  - a unit test with the fake `db/db.js` the starter tests use;
  - the route in `Routes/` beside the existing GET.
- **Seed (`tests/fixtures/seed.sql`):** marks `invite`, `install` and `updates` skipped, so the set-up seed shows no button and the existing screenshots don't change. The seed already has transactions, a Net Worth entry and investment activities.
- **Docs:**
  - AGENTS.md's "Getting started";
  - the user guide's "First steps" and the assistant's copy;
  - `starter-budget.md`, which links here.

## Tests

- **Unit:**
  - the phases and counts with skipped steps;
  - the updates step only while the updater reports;
  - when the button shows;
  - the step-list parsing and checks.
- **API (`specs/api.spec.js`):**
  - the seed's answer, with the new fields and its skipped list;
  - an unknown step or a non-boolean refused with 400.

  These tests don't change the data (the API tests mustn't), so skipping is tested on the page.
- **Page (`specs/pages.spec.js` and `interactions.spec.js`, `@getting-started`):**
  - finishing the last setup step opens "You're set up" (progress answered with `page.route`);
  - the button reads "Optional steps · 0 of 5";
  - Skip and Undo, saved and seen by a second tab;
  - skipping every step removes the button;
  - Show it again brings them back;
  - the Install button shows only when the browser offers the prompt (faked in the test).
- **Screenshots:** "You're set up" on cover, inner and desktop.

## Effort

About a day and a half:

| Part | Time |
| --- | --- |
| Migration, query, routes and backend tests | 2.5 hours |
| Steps module and unit tests | 1.5 hours |
| Checklist, button, Install and Settings | 3.5 hours |
| Seed, page tests and screenshots | 2.5 hours |
| Docs and the guide | 0.5 hours |

## Not covered

- **Telling who skipped a step:** a skip is the household's, with no name on it.
- **Detecting an installed app from the server:** only a device that opens the installed app after this change records it. Someone who installed it earlier but uses the browser on this device still sees the step until they open the installed app once, or skip it.

## Hide this per user (v2.33.1)

At first "Hide this" and the checklist's opening by itself once were per
device, in the browser's storage, so hiding it on the phone left it on the
desktop. Both moved to the user row (migration 031,
`userGettingStartedOpened` and `userGettingStartedHidden`, `PATCH
/api/user/getting-started`): per user rather than per household, since
hiding the checklist is a personal choice while a skipped step is about the
budget. A device that still had the old flags hands them over to the user the
first time it loads.
