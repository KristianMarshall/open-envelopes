# Getting started, round 2: tours that do it with you

**Status: built (v2.42.0, 6 Dec 2026) on `feature/getting-started-tour`, not merged into `dev` yet. How it works now: [getting-started.md](../code/getting-started.md) and [sample-budget.md](../code/sample-budget.md).**

The first round's tours point at things and end. Your first full test showed that a
first-time user needs more: tours that either **help you actually set something up**
(the tour waits while you type your first account) or **demo the feature on a sample
budget** so you can decide whether you want it. The guiding rule, going into AGENTS.md:

> It doesn't matter how great a feature is or how useful: if it's hard to use, no one
> will use it.

And the user should enjoy it: upbeat, a little playful, never fake.

## Decided

- **Sample budget mode** for the "show me around" walkthrough and for demoing Net Worth
  and Portfolio before setting them up: the real pages run on a built-in sample
  household; nothing is ever sent to the server.
- **Demo first, your data only if you want it.** The Net Worth and Portfolio tours show
  the feature on the sample budget, then ask: **"Show me how to add mine"** (the set-up
  tour starts now) or **"Maybe later"** (the tour ends, nothing is added, and the step
  stays open on the checklist for whenever you're ready).
- **Our own colour picker** (MUI `Slider` for hue and shade, more swatches) that never
  refuses a colour: it is darkened or lightened just enough to stay readable, and the
  adjusted swatch is shown.

## Defaults I chose (say if any is wrong)

1. **Example envelopes start at $0**, as the starter set does today. The tour has you
   fill one in yourself, so you watch To Allocate move.
2. **Crossing off an optional step is the household's**, the same as Skip is now. A step
   that is done also shows crossed off, and clicking a crossed-off step's circle brings
   it back (only for steps you crossed off, not ones that are really done).
3. **The tours use your real data.** Your first account, your pay, your first
   transaction and Got Paid are real; sample data is only ever in sample mode.
4. **Net Worth's items get a Settings section**: Settings > Budget > Net Worth, the same
   component the Net Worth page's dialog uses. Both places edit the same items.
5. **The welcome shows once per user.** For someone invited into a budget that's already
   set up, it offers only "Show me around" and "Nah".
6. **Tone:** short sentences, second person, an emoji now and then (not on every stop),
   no exclamation marks on every line. I review every line of text before it merges.

## What changes, by your notes

| Note | Change |
| ---- | ------ |
| Logo too small; blends into the dark top bar | 30 → 36px; a soft glow behind it on the dark bar (I'll send before and after) |
| Optional steps: numbers, greyed steps, Skip | Each circle is a checkbox: tick it to cross the step off (hover and focus say so), and the title strikes through with a slow line-draw animation (none under reduced motion). Done steps are crossed off too. Nothing is greyed, there's no Skip, and the title still starts the tour |
| Install highlights a tiny spot; the prompt waits for the tour's button | Clicking the step shows Chrome's install prompt and the tour's popover together |
| Net Worth tour doesn't set anything up | Demo on the sample budget first (what the chart becomes), then "Show me how to add mine" or "Maybe later". Setting up: into the items, assets and liabilities explained with examples (a house, a car loan), you add your first item, then your first entry |
| Net Worth settings only in a dialog | New Settings section (default 4); Sonnet subagent |
| Portfolio stop 2's text is unclear (screenshot 1); the tour barely starts | Demo the Portfolio on the sample budget (holdings, activity, prices), then "Show me how to add mine" or "Maybe later"; setting up, you add an investment account and the tour carries on into the page and its pieces |
| A or B: set up or demo | Every tour is one or the other; optional-feature tours demo first, then offer set-up |
| Invite should show what the link looks like; drop "passkeys" | The tour shows a preview of the page the invited person sees. The invite flow says "gives them their own account"; passkey settings keep the word |
| Transactions should be a main step | It becomes setup step 5: you add your first transaction with the tour |
| Checklist order; no starter accounts; teach the checklist | The checklist opens with a line on how it works (click a step's title and it walks you through it), not a step of its own. Then "Add your first account": the tour waits while you type its name and balance, and the step ticks off when it's saved |
| Popover covers the next field (screenshot 2) | Pay stops sit to the left on wide screens, so How often stays visible; every stop's side is checked on cover, inner and desktop |
| Pay during the tour; the frequency box closes by itself | You type your pay in the tour. The bug: saving the pay changes the fields' `key`, which rebuilds them and closes the open box. I'll fix it now (sync without a rebuild) |
| Envelopes: add examples during the tour, then a hands-on one | The tour adds the starter envelopes as it shows the page, then you add one using a formula with the income variable and a frequency, watching To Allocate. At the end: "Keep these examples to fill in" or "Start blank" (undoes them) |
| To Allocate's text (screenshot 3) | To the left; warmer wording, and a little left over is fine as a buffer |
| Budget column's text too short (screenshot 4) | It points at a real envelope's cell and shows a formula on it |
| Checklist back after each tour | When a tour ends the checklist opens again, with the next step open |
| Got Paid popup when a paycheque comes in | Into status.md's ideas, not now |
| Got Paid: a real example; unclear it's waiting on me | Waiting stops look different: "Your turn" with a gentle pulse on the target and no Next, and they move on by themselves when it's done (with a "Skip this bit" link) |
| Welcome before the checklist | A welcome with three choices: **"Show me around"** (sample budget walkthrough), **"I get it, help me set up"** (the checklist) and **"Nah, I've got this"** (hides it; Settings can bring it back) |
| Theme as an early optional step | "Make it yours" is the first optional step. Picking a colour now also tints the side panels and the dark top bar by default; the other options stay |
| Principles for agents | AGENTS.md gets the guiding rule and a short "first-run and tours" list (A or B, waiting stops, tone, check each stop on all three screens) |

## Pieces, agents and effort

Phase 1 runs in parallel, each piece in its own worktree branched off
`feature/getting-started-tour`. No two touch the same files.

| Piece | Agent | Files (owner) | Effort |
| ----- | ----- | ------------- | ------ |
| **A. Tour engine:** waiting stops (a condition on setup progress or an element's event; "Your turn" look; move on by themselves), MUI dialogs above the overlay during a tour, an event when a tour ends (the checklist reopens on it), placement helpers, install prompt and popover together | Opus | `tour.js`, `TourStyles.jsx`, new marks documented in `tour.js` | 1.5 days |
| **B. Sample budget mode:** `fetchWrapper` answers every `/api` call from an in-memory sample household (about a year of data, dated from today, including Net Worth and a Portfolio); writes change only the in-memory copy; SSE, the assistant and undo are off. A banner says "Sample budget: nothing here is saved" with Leave. An e2e test proves no write request leaves the page | Opus | `utils/api.js`, new `src/SampleBudget/`, `MainLayout` (banner, no SSE) | 3 to 4 days |
| **C. Checklist and welcome:** optional steps as checkboxes with the strike-through animation and no Skip; transactions as setup step 5; "How this works" first; starter accounts gone; "Make it yours" step; the welcome dialog (its "Show me around" calls B's entry point); reopening after a tour (A's event); backend: the welcome flag (migration), progress for the new steps | Sonnet | `GettingStarted*.jsx`, `gettingStartedSteps.js`, `starterSets.js`, backend `SetupProgress`/`User` queries, a migration | 2 days |
| **D. Colours:** the slider picker, more swatches, automatic contrast instead of refusing (unit-tested), and a picked colour turning on tinted panels and the accent top bar by default | Sonnet | `ColoursSection.jsx`, `MainTheme.js` | 1 day |
| **E. Net Worth in Settings:** a Settings section reusing the dialog's component, its line in the assistant's `SETTINGS_SECTIONS` | Sonnet | `sections.jsx`, `Pages/NetWorth/NetWorthSettings.jsx`, assistant settings list | 0.5 day |
| **Me, alongside:** the pay box bug, logo size and glow, AGENTS.md principles, status ideas, this plan | Orchestrator | `BudgetSettingsSidebar.jsx`, `Topbar.jsx`, docs | 0.5 day |

Phase 2, after A to E merge:

| Piece | Agent | Effort |
| ----- | ----- | ------ |
| **F. Every tour's content:** each tour rewritten as set-up-with-you or demo-first, in one voice; the invite preview; wording away from "passkey" in the invite flow; placement checked with screenshots on cover, inner and desktop | Opus (one agent for one voice) | 3 days |

Phase 3: I review each piece (old beside new screenshots, every line of tour text), merge
it, run the full suite, and update the area guides, `status.md` and the version.

**Total:** about 11 to 12 agent-days, mostly Opus (B and F are the big ones). Wall clock is
less, since phase 1 runs in parallel. Then you test the branch again on the Fold and
the desktop.

## Not in this round

- The Got Paid popup when a paycheque is detected (into status.md's ideas).
- Sample mode for anything beyond showing the app (no "try editing the sample" tours
  beyond what the walkthrough needs).
