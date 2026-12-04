# Getting started: an optional guided tour

**Status: built (4 Dec 2026, v2.41.0).** Still to check by hand: the tours on the Fold (cover and inner) and the install tour on a phone (Chrome's phone install dialog wasn't seen yet).

Follows the checklist in the corner ([starter budget](../features/starter-budget.md))
and its optional steps ([next steps](../features/getting-started-next-steps.md)).
How it works today: [docs/code/getting-started.md](../code/getting-started.md).

## The problem

The checklist explains each step and links to the page where it is done
("Settings › Accounts", "Open Transactions"). Two things go wrong:

- A link jumps to the page but doesn't show where to look on it, or how to
  get there next time without the checklist.
- The checklist sits over the page it sends you to. On the desktop it is in
  the corner, but it still covers the bottom right (Budget Config's pay panel
  before v2.32.3, the grids' paging). On a phone it covers the page, so a link
  closes it.

The user's request: an optional tour (driver.js) in place of the links, that
shows how to get to each part and where to look; a simpler button and
checklist; short summaries in the tour's popovers; the optional steps' tours
started from their headings.

## Decided already

- **driver.js** is the library. It is the one new dependency.
- The tour is **optional**: the checklist never starts one by itself.
- The tour **replaces the links to pages**: the `place` links under the setup
  steps' titles, "Add my own", "Start from scratch", and the next steps' "Open
  …" buttons.
- The button and checklist get simpler.
- An optional step's tour starts from its heading.
- **Answered (4 Dec 2026):**
  - When a tour ends the checklist stays closed (the button pulses when the
    step ticks off).
  - The folded "Setup · 4 of 4 done" line goes.
  - A tour closes the assistant's panel **on a phone only**; on wider screens
    the panel stays open beside the page (see "The assistant's panel").
  - ~~Only the open setup step has Show me.~~ Replaced on 2026-12-04:
    **every step is stoppable and repeatable.** A tour can be closed at any
    stop (its close button, Escape), and a click on any step in the
    checklist, done or not, setup or optional, starts its tour again.
- **Install the app (2026-12-04):** the stop points toward where Chrome
  shows its install dialog, with Install when the prompt waits, else toward
  the browser's ⋮ menu (see the install row below). The user will send
  screenshots of Chrome's dialog to match the wording, so the text lives in
  one place in `tours.js`.
- **The assistant can start a tour too** (`start_tour`, a browser tool; see
  "The assistant starts a tour").
- Kept as they are: the progress API (`GET`/`PATCH /api/setup-progress`,
  `POST .../installed`), the starter sets and their undo steps, Skip (the
  household's), Hide this and opened-once (the user's), "Show it again" in
  Settings. No route or migration changes (the backend only gets the
  assistant's `start_tour`, which has no server side). The
  tour needs nothing stored: it is started by a click, and a tour that was
  seen doesn't need remembering.

## driver.js

- Version 1.14.0 (13 Nov 2026), **MIT** licence, no dependencies.
- About 47 KB minified, **15 KB gzipped** (bundlephobia), plus `driver.css`,
  7.5 KB (1.9 KB gzipped). It goes into the main bundle, since the checklist
  is part of `MainLayout`; it could be loaded with `import()` on the first
  "Show me", but 17 KB doesn't justify the extra code.
- What we use from it (all in its docs, checked for 1.14):
  - `driver({ steps, ... })`, `drive()`, `destroy()`, `isActive()`.
  - A step's `element` as a CSS selector (first match), or none for a popover
    in the middle of the screen.
  - `popover: { title, description, side, align }`.
  - `waitForElement` (ms to wait for a step's element: the next page's loader
    and lazy chunk) and `onElementMissing` (a hook when it never comes).
  - `advanceOn: "click"` (a tap on the highlighted element moves on) and
    `onNextClick` (to make Next do the same tap).
  - `popoverClass` for our theme, `showProgress` with `progressText`,
    `nextBtnText`, `prevBtnText`, `doneBtnText`, `closeBtnLabel`,
    `onDestroyed`.
  - `scrollIntoView: { block: "center" }`, so a target doesn't end up under
    the sticky top bar.
- What it does by itself that matters here:
  - The popover is `role="dialog"` named by its title, keeps Tab inside
    itself, and takes the focus (`focus: "popover"`).
  - Escape and the close button end the tour (`allowClose`); the arrow keys
    move between stops, except while the focus is in a field, a grid or a
    menu (it checks the roles).
  - The overlay is an SVG at `z-index: 10000` with a hole over the target;
    the popover is at `z-index: 1000000000`. Both are above every MUI layer
    (drawers 1200, modals 1300, snackbars 1400, tooltips 1500).
  - While a tour runs, everything but the highlighted element and the popover
    ignores the pointer. The highlighted element stays usable
    (`disableActiveInteraction` stays off), so the user can type their pay
    into the highlighted field.
- **Not used:** its own `driver.js/checklist` (our checklist ticks off from
  the data and has the household's Skip), hints, and the headless build.

## What the user sees

### The checklist, simpler

**Setup phase** ("Getting started · 1 of 4"): the same vertical `Stepper`,
ticked from the data, the first step not done open. Removed: the grey place
link under every title. Every step's title is a button that starts its tour,
done or not (decided 2026-12-04: tours are repeatable). The open step shows:

- its one-line summary (today's `text`, or `startedText` once its starter set
  is in);
- **Show me** (the same as a click on its title; there because a title
  doesn't look like a button);
- the starter button where there is one, as today: **Add starter accounts**,
  **Add starter envelopes** (not once started), and **Set up with the
  assistant** while the assistant is on;
- "Hide this" at the bottom, as today.

"Add my own" and "Start from scratch" go: Show me replaces them. A starter
set still opens its page afterwards, with its snackbar (the result of an
action, not a link).

**Next phase** ("You're set up 🎉"): the optional steps become a plain
`List`, one row per step (not a `Stepper`: a non-linear stepper's titles are
`tab`s, and these start a tour):

- the row's button is the heading: the step's title, with a tick when done,
  "Skipped" (greyed) when skipped, else its one-line summary under it. A click
  starts the step's tour (a done or skipped step's too: it shows where things
  are).
- at the row's end, **Skip** (named "Skip <title>"), or **Undo skip** (named
  "Undo skipping <title>") on a skipped step; none on a done step.
- the transactions row keeps **Import with the assistant** while the
  assistant is on, as a second small button under it (it opens the panel, not
  a page).

Removed from the next phase: each step's open content and its "Open …"
button, and the folded "Setup · 4 of 4 done" line (decided: the setup
steps need no replay from here).
Kept: the title, its one line, "Hide this" and **Done for now**.

### The button

Unchanged: the corner, the label and count, the badge on a phone, the pulse,
opening by itself the first time and when setup finishes, room at the end of
a phone's page. Simpler: `onFollow` goes (no links in the checklist any
more). Added: while a tour runs, the button and the checklist are hidden
(not rendered), and a tour starting closes the checklist. When the tour ends
the button comes back with the checklist closed; the button pulses when the
step ticks off, as today.

### The tours

Every tour has the same frame:

- It starts from the page the user is on. Its first stops show how to get to
  the step's page: the menu, then (for Settings) the section. A stop that
  goes somewhere has **Next** do the tap for the user, and tapping the
  highlighted link does the same; the next stop waits for its element (up to
  8 seconds) while the page loads.
- If the user is already on the step's page, the stops that get there are
  left out.
- Then two or three stops on the page: where to look and what to do, each a
  title and one or two short sentences.
- The progress reads "2 of 4". Buttons: Back, Next, and **Done** on the last.
  The close button is named "Close tour".
- A stop whose element opens something over the page (a dialog, a menu) is
  always the tour's last: tapping it ends the tour, so the dialog isn't
  under the overlay (see "Doing the step during the tour").

**Getting to a page** (the stops in front of every tour but install):

| Screen | Stops |
| --- | --- |
| Cover (window below 600px: the menu is a temporary drawer) | 1. The top bar's menu button: "**The menu** · Tap ☰ to open the menu." 2. The page's link in the drawer: "**Envelope Transfer** · Every page is in this menu." |
| Inner (875px: the menu is docked, icons only) and desktop (docked, open from 1200px) | 1. The page's link in the sidebar: "**Envelope Transfer** · Every page is in the menu on the left." On the inner screen the text names the icon: "The envelope with an arrow is Envelope Transfer." |
| Settings sections, every screen | The Settings link (as above), then the section in Settings' list: "**Accounts** · Settings lists its sections here; Accounts is under Budget." On a page under `xl` Settings opens on the list; from `xl` the list is beside Budget Config. The same element either way. |

**Setup steps:**

1. **Add your accounts** (Settings › Accounts):
   - Getting there: menu, Settings, Accounts.
   - "**Your accounts** · Each bank account and card you budget from. Rename or delete the ones you don't need." Element: the table (grid) or, in list view, the first card.
   - Wide: "**Starting Balance** · Type each account's balance today. That money goes to Available to Budget." Element: the Starting Balance column header. List view: "**An account** · Tap an account to give it today's balance." Element: the first card (the last stop: it opens the dialog).
   - Last: "**Add Account** · Add any account the list doesn't have yet." Element: the toolbar's Add Account button.
2. **Set your pay** (Settings › Budget Config):
   - Getting there: menu, Settings, Budget Config.
   - "**Your pay** · Your average paycheque. Type it here." Element: the Avg Paycheque field (docked panel on the desktop, the box above the table on cover and inner).
   - "**How often** · Weekly, every two weeks, twice a month or monthly." Element: Frequency.
   - Last: "**Monthly Income** · What you have to budget each month, worked out from the two." Element: Monthly Income.
3. **Set up your envelopes** (Settings › Budget Config):
   - Getting there: as above.
   - "**To Allocate in Budget** · Your monthly income less what the envelopes take. Bring it to $0." Element: To Allocate (the docked panel's heading, or the strip above the table).
   - Wide: "**Budget** · Each envelope's amount for its frequency. A formula works too, like =1200/2." Element: the Budget column header. List view: "**An envelope** · Tap an envelope to give it its amount." Element: the first envelope card (opens the dialog: last stop).
   - Last on wide screens: "**Add Envelope** · Add your own; groups keep them in order." Element: Add Envelope.
4. **Fill your envelopes** (Envelope Transfer):
   - Getting there: menu, Envelope Transfer.
   - "**Envelope Transfer** · Money moving between envelopes. Got Paid adds a row per envelope." Element: the grid or first card.
   - Last: "**Got Paid** · Tap it each payday: it moves your pay into every envelope." Element: Got Paid (tapping it runs Got Paid and ends the tour).

**Optional steps:**

| Step | Page | Stops on the page |
| --- | --- | --- |
| Add your transactions | Transactions | "**Transactions** · Everything you spend and earn, newest first." (grid or first card); "**Add** · Add one by hand." (the toolbar's add button, last). With the assistant on, first: "**The assistant** · It can read a statement and add them for you." (the top bar's assistant button) |
| Install the app | none | One stop, no element: the popover is placed toward where Chrome shows its own UI, since the tour can't highlight the browser's. **With the prompt** (`useInstallPrompt()`): on the desktop (matched to Chrome's dialog from the user's screenshot, 2026-12-04: a box titled "Install app" at the top centre of the window, just under the address bar, with Learn more, Cancel and Install) the popover sits at the top centre, "**Install the app** · Choose Install here, then Install in the box Chrome shows at the top of the window. Later, the install icon at the right end of the address bar does the same."; on a phone (wording to match the user's screenshot when it comes) it sits at the bottom, "… in the sheet that slides up from the bottom."; Done reads **Install** and calls `promptInstall()` (Chrome's own dialog). **Without it:** top right on both, "Open your browser's ⋮ menu and choose Install app (on a phone: Add to Home screen)." The text is one constant in `tours.js`, to match Chrome's wording from the user's screenshots later. Placement: driver.js centres a popover without an element, so the stop points at a 1×1 fixed anchor element (`data-tour="browser-top"` top centre, `"browser-menu"` top right for the ⋮ menu, `"browser-bottom"` bottom centre) rendered by the tour module, with a stage padding of 0. |
| Track your net worth | Net Worth | "**Items** · First list what you own and owe here." (the toolbar's Settings button); "**Add entry** · Then each month, add an entry with their values." (last) |
| Track your investments | Settings › Accounts | "**Add Account** · Add an investment account and turn on Investment. Portfolio then shows in the menu." (Add Account, last) |
| Invite someone | Settings › Users and passkeys | "**Invite someone** · Makes a one-time link for someone in your household. They make their own passkey." (the button, last) |
| Turn on automatic updates | Settings › Display and updates | "**Automatic updates** · New versions install at night, after a backup." (the switch "Install updates automatically at night"; last) |

The text above is a first draft to tighten while building; each stop stays at
two sentences or fewer.

### The three screens

- **Cover (480×1120).** The menu is a temporary drawer, so getting to a page
  is two stops: ☰, then the link in the drawer. Next on the ☰ stop opens the
  drawer (it taps the button), and so does the user's own tap. The drawer is
  a MUI `Modal`: it traps the focus and hides its siblings from screen
  readers. While a tour runs, `Sidebar` passes the drawer
  `ModalProps={{ disableEnforceFocus: true, disableAutoFocus: true }}` so
  the focus can stay in the popover (a small `useTourActive()` tells it). A
  tap on the drawer's link navigates and closes it (as today). Pages are in
  list view, so the on-page stops point at cards and the toolbar's icon
  buttons. Popovers are 250 to 300px wide and sit below or above the target.
  The checklist's paper is hidden during the tour, so nothing covers the
  page but the popover.
- **Inner (875×971).** The menu is docked and shows icons only; tooltips
  don't show under the overlay, so the stop's text names the icon. Pages are
  under 1200px, so Budget Config's pay is above the table, and grids are
  grids (the page is over 600px), unless the assistant's panel is open
  beside it: then the page is under 600px and shows cards (see "The
  assistant's panel"). Settings opens on its list.
- **Desktop (about 1986×1127).** The menu is open, with names. Settings shows
  its list beside the section; Budget Config's pay is in its docked panel.
  The popover sits beside its target (`side: "right"` for menu items,
  `"left"` for the docked panel, `"bottom"` for toolbar buttons).
- **A target off screen:** driver.js scrolls it into view
  (`scrollIntoView: { block: "center" }`); Budget Config's sticky To Allocate
  strip and the sticky top bar stay clear.
- **Which variant of a stop:** two choices, both made when the tour starts:
  the menu is a drawer while the **window** is below `sm` (it is chrome, as
  in `Sidebar`), and the page shows cards while the **page** is below
  `LIST_VIEW_BREAKPOINT` (`usePageMediaQuery`, as the grids decide). They are
  arguments of the pure function that builds the stops. Every on-page stop
  has a card variant (the cover needs one anyway), so a narrow page is
  covered on any screen.

### Moving between pages

- The `driver` instance lives in a module, not a component, so it survives
  the route change (`MainLayout` stays mounted; the checklist is unmounted
  while the tour runs).
- A "go there" stop's Next calls `element.click()` on the `NavLink`, so React
  Router navigates as for a tap; no `navigate` is needed in the tour module.
- The next stop's element appears only once the loader and the page's lazy
  chunk are in: `waitForElement: 8000` on every stop. driver.js shows the
  popover as waiting meanwhile.
- If the element never comes (the user went elsewhere with the browser's
  Back, an error page), `onElementMissing` ends the tour.
- A revalidation (an SSE burst, a save) can re-render the target; driver.js
  follows a replaced element (`waitForRemovedElement`, `onElementReplaced`).
  Phase 1 checks this on a grid.

### The assistant, layers, colours

- **The assistant's panel** (decided): on a phone (window below 600px,
  where the panel is a full-screen dialog over the page) a tour closes it
  when it starts (`setAssistantOpen(false)`); the conversation stays, since
  the panel stays mounted, and the top bar's button opens it again. On wider
  screens the panel stays open beside the page:
  - The page is narrower, so the tour picks its stops from the **page's**
    width when it starts, as the grids do: on the inner screen with the panel
    open the page is under 600px, so the stops are the card ones (the same
    as the cover's, with the docked menu's getting-there stops). Budget
    Config's pay is then above the table, which the `data-tour="pay"`
    target doesn't care about (both variants carry it).
  - The panel is dimmed and ignores the pointer during the tour, like the
    rest of the page; a reply still streaming carries on in it.
  - Resizing the panel during a tour can't happen (it ignores the pointer).
    A width change from something else (rotating the Fold) leaves a stop on a
    target that may no longer be there; driver.js waits for it, then ends
    the tour (`onElementMissing`). Not handled further.
- **Layers:** the overlay and popover are above every MUI layer, so the
  getting-started button (`zIndex.drawer`), docked drawers and snackbars are
  under the dim. A snackbar during a tour (an error) shows dimmed; it is rare
  and readable.
- **Theme:** `Components/GettingStarted/TourStyles.jsx` renders MUI's
  `GlobalStyles` for `.driver-popover.app-tour` from the theme: background
  `background.paper`, text `text.primary` and `text.secondary`, the theme's
  font, radius and `shadows[8]`, the arrow's border colour per side to
  match, Next and Done in `primary.main` with `primary.contrastText`, Back and
  the close button in `text.secondary`, a focus ring in `primary.main`. It is
  mounted inside `MainLayout`'s `ThemeProvider`, so it follows dark mode and
  the user's accent (the theme has no CSS variables, so the colours come from
  `theme.palette` in JavaScript, as elsewhere). The overlay stays black at
  0.6 in both modes. `driver.css` is imported once, in the tour module.

### Focus and screen readers

- The popover is a dialog named by its title and takes the focus; Tab stays
  in it. Its description is plain text (no HTML from us beyond what the
  definitions hold).
- When the tour ends, the focus goes to the getting-started button
  (`onDestroyed`), which is back by then; if it isn't (setup just finished),
  to `<main>`.
- The progress text and button names are plain words ("2 of 4", Back, Next,
  Done, "Close tour").
- Phase 1 checks on cover that the drawer's `Modal` doesn't hide the popover
  from the accessibility tree (`aria-hidden` on the body's other children).
  If it does, the popover's element gets `aria-hidden` removed in the stop's
  `onHighlighted`, or the drawer gets `disablePortal` during a tour.

### Doing the step during the tour

- The highlighted element works: a field can be typed into (the pay), a
  link followed. Everything else is dimmed and ignores the pointer.
- A click on an element that opens something over the page (Add Account,
  Add Envelope, a card on a phone, Got Paid, Invite someone, Settings on Net
  Worth) would open it under the overlay (dialogs are at 1300). So those are
  always the last stop, with `advanceOn: "click"`: the tap ends the tour and
  the dialog is usable. The tour's definitions are checked for this by a unit
  test (a stop marked `opens: true` must be last).
- The starter buttons are in the checklist, which is hidden during a tour, so
  they can't be clicked mid-tour.
- When the step ticks off during a tour (the pay saved on blur), the tour
  carries on; the checklist shows the tick afterwards.

## Code

Three new files beside the checklist, all in `Components/GettingStarted/`:

- **`tours.js`** (pure, unit-tested): the tour of each step as data.
  `tourStops(stepId, { menuIsDrawer, listView, pathname, canInstall,
  assistantEnabled })` returns driver.js steps (`element` selector, `popover`
  text and side, and `opens` for a last stop). One small helper,
  `goTo(link, section)`, makes the stops that get to a page (one or two for
  the menu, one more for a Settings section) and drops them when `pathname`
  is already there. No step classes, no registry: one object per step ID,
  setup and next steps together.
- **`tour.js`** (the one module that imports driver.js and `driver.css`):
  `startTour(stops)` makes the driver with our fixed config (`popoverClass:
  "app-tour"`, `showProgress`, `waitForElement`, `onElementMissing`,
  `scrollIntoView`, the button texts, Next on a "go there" stop clicking
  the element, `onDestroyed`), ends a running one first, and drives it;
  `useTourActive()` (`useSyncExternalStore`, as `assistantDrawerWidth.js`
  does) says whether one runs. Nothing else is exported until something
  needs it.
- **`TourStyles.jsx`**: the theme, above; mounted once in `MainLayout`.

Changed:

- `GettingStarted.jsx`: every step's title starts its tour, Show me in the
  open setup step, the next steps as a
  `List`, the place links, "Add my own", "Start from scratch", the "Open …"
  buttons and the folded setup line removed. `STEP_TEXT` loses `place`;
  `NEXT_STEPS` (in `gettingStartedSteps.js`) loses `link`. The checklist
  calls `onShowMe(stepId)`.
- `GettingStartedFab.jsx`: `onShowMe` closes the checklist, closes the
  assistant on a phone and calls `startStepTour(stepId, ...)`; renders
  nothing while `useTourActive()`; `onFollow` goes.
- `tour.js` also has `startStepTour(stepId, { assistantEnabled, updates })`,
  the one way a step's tour starts (the checklist and the assistant): it
  reads the window's width (`matchMedia`), the page's width (a
  `getPageWidth()` export added to `usePageMediaQuery.js`, beside its
  observer), `window.location.pathname` and whether an install prompt waits
  (an `installPromptWaiting()` export beside `useInstallPrompt`), builds the
  stops with `tourStops` and starts them. It throws for an unknown step and
  for `updates` while the updater doesn't report (its switch isn't on the
  page). Closing the assistant's panel is the caller's job.
- `Sidebar.jsx`: the drawer's `ModalProps` during a tour.
- **Targets:** stable `data-tour` attributes, one per target, since most
  targets have no ID and driver.js takes a CSS selector. Tests can use them
  too, though they keep using roles and names for what the user sees.
  - `SidebarLink`: `data-tour="menu-<name>"` (from the route's name:
    `menu-settings`, `menu-envelope-transfer`); the top bar's menu button
    `data-tour="menu"`.
  - `SettingsNav`: `data-tour="settings-<path>"` (`settings-accounts`).
  - `ToolbarActionButton` gets a `tour` prop, set as `data-tour` on the
    button in both forms (it spreads nothing today): Add Account, Add
    Envelope, Got Paid, Net Worth's Add entry and Settings, Transactions'
    add row.
  - `BudgetSettingsSidebar`: `data-tour="pay"`, `"frequency"`,
    `"monthly-income"`, `"to-allocate"` (both the docked heading and the
    strip; only one shows).
  - The first card in list view: `data-tour="card"` on the card roots of
    Settings > Accounts, Budget Config, Envelope Transfer and Transactions
    (driver.js takes the first match).
  - Grids and column headers: MUI's own `[data-field="…"]` on the header
    (`startingBalance`, `categoryBudgetFormula`) and `.MuiDataGrid-root` in
    the page's `data-tour` wrapper where a stop points at the whole table.
  - `UserSettings`' Invite someone, `UpdatesSection`'s switch, the top bar's
    assistant button.
  - The exact list is fixed in phase 2; every selector in `tours.js` is
    covered by an e2e test that runs its tour.

Out of scope: a tour of the whole app, a tour that starts by itself,
remembering which tours were seen, tours in other places than the
checklist, and a "Help" menu.

## Tests

- **Unit (Vitest, `tours.test.js`):** every setup and next step has a tour;
  the cover variant starts with the menu stop and the wide one doesn't; a
  Settings section adds its section stop; already on the page drops the
  getting-there stops; list view picks the card stops; the install tour's
  Done reads Install only with the prompt; the assistant stop only with the
  assistant on; a stop that opens something is last.
  `gettingStartedSteps.test.js` loses the `link` checks.
- **Page tests (`specs/pages.spec.js`, "getting started", `@getting-started`):**
  the progress is still answered with `page.route` and the user's flags with
  `fakeGettingStartedUser`, since the read-only projects share one seeded,
  set-up user. Never the top bar's Undo.
  - A done setup step's title starts its tour again; the close button and
    Escape end a tour at a middle stop.
  - Desktop: Show me on the accounts step: the checklist and its button
    hide; the popover (`getByRole("dialog", { name: "Accounts" })`, the
    stop's title) points at the sidebar's Settings link
    (`.driver-active-element` has `data-tour="menu-settings"`); Next goes to
    Settings, then Accounts (the URL), then the Starting Balance header; Done
    ends it, the button is back and has the focus.
  - Desktop, set up: a click on "Track your net worth" starts its tour from
    the Dashboard and ends on Add entry; Skip and Undo skip on a row.
  - Cover (`test.use({ viewport: { width: 480, height: 1120 } })`, as the
    spec's phone tests do): the envelopes tour opens the drawer from the ☰
    stop, the drawer's link goes to Settings, then Budget Config, then To
    Allocate and the first card; tapping the card ends the tour and opens the
    envelope dialog. Escape ends a tour.
  - The install tour's Install after a faked `beforeinstallprompt`.
  - Existing tests that follow the removed links ("Add my own", "Open
    Transactions", the place links, "Setup · 4 of 4 done") change to the
    tour or go.
- **Inner with the assistant open:** one page test on the inner screen
  (875×971) starts the envelopes tour with the panel open and checks that
  the stops are the card ones and the panel is still open.
- **Screenshots (`responsive-screens.spec.js`):** re-record
  `getting-started` and `getting-started-set-up` (cover, inner, desktop) and
  `getting-started-dark` (inner); replace `getting-started-budget-config`
  (which followed a link) with `getting-started-tour`: the pay stop of the
  pay tour on Budget Config, on the three screens, and one in the dark
  scheme on inner (the popover's colours). The checklist's `checklistOpened`
  wait stays; a tour screenshot waits for the popover's fade-in to finish
  (as `checklistOpened` waits for the checklist's `Grow`), rather than
  turning animation off for the tests.
- **Run:** `TEST_TAGS=@getting-started` while working; `@layout` once, since
  the sidebar and top bar get attributes.

## Docs (when built)

- `docs/code/getting-started.md`: the tours (`tours.js`, `tour.js`,
  `TourStyles.jsx`), `data-tour`, the simpler checklist and button.
- `docs/code/assistant.md`: `start_tour` under "Views and charts" (the list
  of browser tools, the mock phrase, the tests).
- `docs/user/guide.md` "First steps" (the checklist's Show me, the tour, the
  optional steps' headings), copied to
  `eb-backend/Assistant/guides/user-guide.md` (`assistantGuides.test.js`
  fails while they differ).
- `docs/features/starter-budget.md` and `getting-started-next-steps.md`: a
  "Since then" line linking here.
- This plan moves to `docs/features/` when it ships.
- For the user: retake the "First steps" screenshot in `docs/user/images/`
  if it shows the checklist, and try a tour on the Fold.

## Phases

| Phase | What | Effort | Model |
| --- | --- | --- | --- |
| 1 | Add driver.js. `tour.js`, `TourStyles.jsx`, the Sidebar's `ModalProps`, the FAB hiding during a tour, and the accounts tour end to end (its `data-tour` targets). Check on cover: the drawer and focus, `aria-hidden`, a target replaced by a revalidation, waiting across a route change, the theme in dark mode. One e2e test. | 0.75 day | Opus (cross-cutting, the library's edges) |
| 2 | `tours.js` for every step with its unit tests, the remaining `data-tour` targets, the `tour` prop of `ToolbarActionButton`. | 0.75 day | Sonnet (follows phase 1's pattern; the stops are listed here) |
| 3 | The simpler checklist (Show me, the next steps as a list with Skip, removed links and fold) and button (`onFollow` gone, `onShowMe`). | 0.5 day | Sonnet |
| 4 | E2E tests above; screenshots looked at and re-recorded. | 0.75 day | Sonnet for the tests; Haiku for the side-by-side images and re-recording |
| 5 | The assistant's `start_tour` (below): the tool, its label, the prompt line, the mock phrase, the browser side, a unit test and two e2e tests. | 0.5 day | Sonnet (follows `open_page`) |
| 6 | Docs: the area guides (getting started, assistant), the user guide and its copy, the feature docs' links. | 0.25 day | Haiku |
| | Review, full suite | 0.25 day | Opus (orchestrator) |

About **3.75 days**. Phases 2 and 3 touch different files and can run side by
side after phase 1; phase 4 needs both; phase 5 needs phase 2 (the tours)
and can run beside phases 3 and 4.

## The assistant starts a tour

The user: "it would be nice if the assistant could start the tour as well."
A browser tool beside `open_page` ([docs/code/assistant.md](../code/assistant.md),
"Views and charts" and "Page context").

- **The tool:** `start_tour` in `eb-backend/Assistant/tools/browser.js`,
  `browser: true`, `readOnly: true`, so no approval, and
  `registerMcpTools` skips it (an outside agent has no page). Input:
  `{ tour }`, a `z.enum` of the step IDs (`accounts`, `pay`, `envelopes`,
  `gotPaid`, `transactions`, `install`, `netWorth`, `portfolio`, `invite`,
  `updates`). The description says what each shows, in one line each. A
  backend test reads the IDs from `eb-frontend/src/Components/GettingStarted/tours.js`
  and fails when the two lists differ (skipped without the frontend, as
  `assistantPage.test.js` reads `sections.jsx`).
- **The browser side:** `runBrowserTool` (`Assistant/browserTools.js`) gets a
  `start_tour` case: on a phone it closes the panel first (the panel passes
  its close function in the tool's context), then calls `startStepTour(tour,
  { assistantEnabled: true, updates })` and answers at once: "Started the
  <title> tour (4 stops). The user is going through it now." It doesn't wait
  for the tour to end, so the conversation isn't held up. A thrown error
  (unknown tour, `updates` without the updater) is the tool's error, which
  the model reads.
- **Moving pages:** the tour leaves the page only when the user taps Next or
  the highlighted link, so `start_tour` needs no ask under "Ask before
  changes" (unlike `open_page` leaving the page). It doesn't start any tour
  the user can't stop: Escape and the close button end it.
- **On a phone** (decided here): the chat covers the page and the tour needs
  the page, so the panel closes when the tour starts and stays closed after
  it. The model's short reply after the call lands in the conversation; the
  top bar's assistant button shows it. Reopening the panel when the tour ends
  was left out: the user is then on the step's page, where they do the step.
- **The label:** "Started a tour" in `toolLabels.js`; the card shows the
  label alone, as `open_page`'s does.
- **The prompt:** one line in `Assistant/systemPrompt.js` (fixed text): when
  the user asks where something is or how to set up one of these
  (accounts, pay, envelopes, Got Paid, transactions, net worth,
  investments, inviting someone, installing the app, automatic updates),
  offer the tour, or start it when they ask to be shown; say in one line that
  it is on screen and don't repeat its stops; on the `covers` layout say the
  chat closes while it runs.
- **The mock:** "show me how to add accounts" calls `start_tour` with
  `accounts`, then "Here's the tour.".
- **Tests:** `browserTools.test.js` if a pure part is added (the result
  text); `specs/interactions.spec.js` (`@assistant`, with the other browser
  tool tests): on the desktop the phrase starts the tour (the first stop's
  popover shows, the panel stays open and dimmed), Escape ends it; on the
  cover the panel closes and the tour shows. The API isn't involved.
- **Later, not in this plan:** the assistant making tours on the fly (its own
  stops for whatever it is explaining), and a larger library of standard
  tours beyond the getting-started steps for it to start. The user expects a
  mix of the two eventually. `tours.js` as plain data and one
  `startStepTour` are a fair start for both; nothing is built for them now.

## Open questions

None left. The four were answered on 4 Dec 2026 (see "Decided already").

## What doesn't fit the request as asked

- **The starter sets aren't links**, so the tour can't replace them: Add
  starter accounts and Add starter envelopes stay in the checklist, and still
  open their page after adding (with the snackbar).
- **Install the app has nothing in the app to point at** (the browser's own
  dialog and menu), so its one stop points toward where Chrome shows them,
  through an invisible anchor at the window's edge, with Install when the
  browser offered its prompt.
- **Dialogs open under driver.js's overlay** (MUI's 1300 against 10000), so a
  stop can't carry on after the user taps a button that opens one: such a
  stop is always the last.
- **The phone's menu is a modal drawer** that traps the focus; it needs
  `disableEnforceFocus` while a tour runs, and its `aria-hidden` handling
  is to check in phase 1.
- **`ToolbarActionButton` can't carry an attribute** today, so it gets a
  `tour` prop.
- **The button itself changes little:** the simplification is mostly in the
  checklist. The button only loses `onFollow` and hides during a tour.
