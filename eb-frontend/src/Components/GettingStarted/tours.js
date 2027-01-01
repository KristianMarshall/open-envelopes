// The getting-started tours as data (plans: docs/features/getting-started-tour.md,
// docs/features/getting-started-round-2.md, docs/features/getting-started-round-3.md):
// for each checklist step, the stops
// that show how to get to its page (the menu, then a Settings section) and
// what to do there. A set-up tour does it with the user: it waits while they
// type their first account, their pay, an envelope, a transaction. A demo
// (`sample`: the page it starts on) runs on the sample budget
// (SampleBudget/), tour.js reloading into it first: the welcome's look
// around, and Net Worth and the Portfolio, which end by offering their
// set-up tours (`netWorthSetUp`, `portfolioSetUp`, after leaving the sample).
// tour.js turns the stops into a driver.js tour, and the tests read them.
// Pure, but for the envelopes tour's choices, which add and take out the
// starter envelopes (starterSets.js).
//
// A stop is a driver.js step: `element` is a CSS selector, a `data-tour`
// attribute, MUI's own `data-field` on a column header, or a cell of a
// marked table, and `popover` its title and text. The text may hold a little
// HTML (`<code>` for a formula as typed), and may be a function of what the
// tours read (tour.js: `{ progress, available, gotPaidTotal }`), written when the stop
// shows. The texts use words that fit any device ("choose", "select",
// "open"; never "tap" or "click"), and name keys where they matter. Each
// page's own stops show the page or its table before a part of it. Ours on top:
//   goes   a link: tapping it moves on. The stop shows "Your turn", the link
//          pulses, and Take me there (in Next's place) taps it for the user
//   explainsMenu  the stop says where every page is: once per browser (tour.js
//          remembers it; `menuExplained` below)
//   opens  the element opens something over the page (a dialog, a new row):
//          it is the tour's last stop, and tapping it ends the tour
//   waitsFor  the user's turn: `({ progress, hasInvestments }) => boolean`,
//          where `progress` is the main loader's `setupProgress` (GET
//          /api/setup-progress) and `hasInvestments` its own.
//          The stop shows "Your turn" and pulses its element, which stays
//          usable (dialogs and their menus open above the tour, which steps
//          aside meanwhile); Next makes way for Skip this bit. It is checked
//          when the stop shows, after every save (the loader reads the
//          progress again) and when the page changes, so it may look at the
//          page too; once true, a tick, and the tour moves on by itself (or
//          finishes, on the last stop). A stop whose condition already holds
//          when it shows says "Done ✓" and waits for Next. Its text may be a
//          function of the same, written again when it changes
//   choices  `[{ label, onChoose }]`: buttons in place of Next and Done (the
//          last is the main one). `onChoose({ tour, revalidate })` decides
//          what follows: `tour.next()` moves on (or finishes), `tour.end()`
//          ends the tour (not as done), `tour.start(stepId)` starts that
//          step's tour, `tour.leaveSample(path, stepId)` leaves the sample
//          budget for that page and starts that step's tour there (none
//          without one); `revalidate()` reads the loaders again after a save.
//          The buttons wait while it runs
//   fallback  a selector used when `element` isn't on the page (list view's
//          first card on an empty list: the page's Add button instead);
//          beside any other mark
//   disableActiveInteraction  (driver.js's own) the element can't be tapped
//   installs  the browser's own install prompt shows with the popover, which
//          says what to choose in it (tour.js); Done only closes the popover
//
// Placement: a popover never covers the field the user fills next. Where
// the stop's element has a field below it (the pay, then how often), it sits
// to the left on a wide screen and above on a phone.
import { addStarterEnvelopes, removeUntouchedStarter } from "./starterSets";

// One stop: the element, the popover's title and text, the side it sits on,
// and our marks (above)
const stop = (element, title, description, side, marks) => ({
  element,
  popover: { title, description, side },
  ...marks,
});

/**
 * The stops that get to a page from wherever the user is: the menu's link
 * (on a phone the menu button first, since the menu is a drawer there), then,
 * for a Settings section, the section in Settings' list, saying what it's for
 * (`why`). None when the user is already there; only the section when
 * Settings' list is open. Where every page is gets said on a browser's first
 * menu stop only (`menuExplained`); the highlight shows which icon it is.
 */
function goTo({ menu, section, why }, { menuIsDrawer, menuExplained, pathname }) {
  const path = section ? `/settings/${section.path}` : menu.path;
  if (pathname === path) return [];

  const stops = [];
  if (!(section && pathname === "/settings")) {
    const explain = !menuExplained;
    // The menu is on every page (page null: wherever the user is)
    if (menuIsDrawer)
      stops.push(
        stop('[data-tour="menu"]', "The menu", explain ? "Every page is in the menu. Open it." : "Open the menu.", "bottom", {
          goes: true,
          page: null,
          ...(explain && { explainsMenu: true }),
        }),
      );
    const explainHere = explain && !menuIsDrawer;
    stops.push(
      stop(
        `[data-tour="menu-${menu.tour}"]`,
        menu.name,
        `${explainHere ? "Every page is in the menu on the left. " : ""}Choose <strong>${menu.name}</strong>.`,
        "right",
        { goes: true, page: null, ...(explainHere && { explainsMenu: true }) },
      ),
    );
  }
  if (section)
    stops.push(
      stop(`[data-tour="settings-${section.path}"]`, section.title, `In Settings, choose <strong>${section.title}</strong> ${why}.`, "right", {
        goes: true,
        page: "/settings",
      }),
    );
  return stops;
}

// The menu's pages that tours go through (`tour` is the sidebar link's
// `data-tour` name, `path` the address)
const SETTINGS = { name: "Settings", tour: "settings", path: "/settings" };
const TRANSACTIONS = { name: "Transactions", tour: "transactions", path: "/transactions" };
const ENVELOPE_TRANSFER = { name: "Envelope Transfer", tour: "envelope-transfer", path: "/envelope-transfer" };
const NET_WORTH = { name: "Net Worth", tour: "net-worth", path: "/networth" };
const PORTFOLIO = { name: "Portfolio", tour: "portfolio", path: "/portfolio" };
const ACCOUNT_REPORTS = { name: "Account Reports", tour: "account-reports", path: "/reports/account" };

// Settings sections (the titles of Pages/Settings/sections.jsx), each with
// what the tour goes there for
const ACCOUNTS_PAGE = {
  menu: SETTINGS,
  name: "Accounts",
  section: { path: "accounts", title: "Accounts" },
  why: "to manage your accounts",
};
const BUDGET_PAGE = {
  menu: SETTINGS,
  name: "Budget Config",
  section: { path: "budget", title: "Budget Config" },
  why: "to set your pay and envelopes",
};
const USERS_PAGE = {
  menu: SETTINGS,
  name: "Users and passkeys",
  section: { path: "users", title: "Users and passkeys" },
  why: "to invite someone",
};
const DISPLAY_PAGE = {
  menu: SETTINGS,
  name: "Display and updates",
  section: { path: "display", title: "Display and updates" },
};

// Budget Config's table, and the Budget cell of its first envelope (a
// group's heading row has none to show)
const BUDGET_TABLE = '[data-tour="budget-table"]';
const FIRST_BUDGET_CELL =
  '[data-tour="budget-table"] .MuiDataGrid-row:not(.tint-heading) [role="gridcell"][data-field="categoryBudgetFormula"]';
const TO_ALLOCATE = '[data-tour="to-allocate"]';
// The sample budget's banner (SampleBudget/SampleBanner.jsx), with Leave
const SAMPLE_BANNER = '[data-tour="sample-banner"]';
const ENVELOPE_TRANSFER_TABLE = '[data-tour="envelope-transfer-table"]';

// A waiting stop's check that a table gained rows since the stop first
// checked (the grid's row count): for the sample budget, whose progress is
// always done
function rowsAdded(table) {
  let before = null;
  return () => {
    const grid = document.querySelector(`${table} [aria-rowcount]`);
    if (!grid) return false;
    const rows = Number(grid.getAttribute("aria-rowcount"));
    before ??= rows;
    return rows > before;
  };
}

// A waiting stop's check that one more envelope has an amount than when the
// stop first checked
function oneMoreBudgeted() {
  let before = null;
  return ({ progress }) => {
    const now = progress?.budgetedEnvelopes ?? 0;
    before ??= now;
    return now > before;
  };
}

// Whether Got Paid has nothing to move (its total on Envelope Transfer; null
// on other pages): the envelopes have all they need this month, and choosing
// it does nothing, so a stop that waits for it is done
const nothingToMove = ({ gotPaidTotal }) => gotPaidTotal === 0;

// The install tour has no page: its one popover sits where the browser shows
// its own install UI, which a tour can't highlight, and shows at the same time
// as the browser's install prompt (tour.js). tour.js puts a 1px anchor
// at each spot (`data-tour` below). The texts follow Chrome's wording and are
// easy to change here. Desktop: Chrome's "Install app" box at the top centre
// just under the address bar, and the install icon at the right end of the
// address bar. Phone: the sheet that slides up from the bottom (to match a
// screenshot of Chrome's on the Fold). On a desktop the popover sits at the
// bottom centre, out from under Chrome's box.
const INSTALL = {
  title: "Install the app",
  desktop: {
    anchor: '[data-tour="browser-bottom"]',
    side: "top",
    text: "Chrome is asking now: choose Install in its box above, at the top of the window, and the app gets a window of its own. 📲 Later, the install icon at the right end of the address bar does the same.",
  },
  phone: {
    anchor: '[data-tour="browser-bottom"]',
    side: "top",
    text: "Chrome is asking now: choose Install in the sheet at the bottom, and the app lands on your home screen. 📲",
  },
  // The browser has no install prompt to show (it was used, or the browser
  // offers none): point at its menu instead
  menu: {
    anchor: '[data-tour="browser-menu"]',
    side: "bottom",
    text: "Open your browser's ⋮ menu and choose Install app (on a phone: Add to Home screen). It then opens like any other app.",
  },
};

// The page an invite link opens (Pages/PasskeyLink, its invite screen), in
// small: the invite tour shows it, so there are no surprises
const INVITE_PREVIEW = `They open it on their phone or computer and see this:
<span class="app-tour-preview" role="img" aria-label="The invite page: Join the household's budget, with a button to create their passkey">
  <strong>Join the household's budget</strong>
  <span><em>Your name</em> invited you. Make your own account to join.</span>
  <ol><li>Create a passkey: their fingerprint, face or screen lock, no password</li><li>Start budgeting</li></ol>
  <span class="app-tour-preview-button">Create passkey</span>
</span>`;

// The sample's Net Worth and Portfolio, for their demos and the look around's
// optional part
const netWorthLook = () => [
  stop(
    '[data-tour="net-worth-figures"]',
    "Net worth",
    "Everything you own, less everything you owe. This household has its bank accounts, an RRSP and a car, and still owes on the car loan.",
    "bottom",
  ),
  stop(
    '[data-tour="net-worth-chart"]',
    "Month by month",
    "A bar for each thing, every month: what you own above the line, what you owe below it, and the line is your net worth. Drag across the chart to see how much it changed.",
    "bottom",
  ),
];
const portfolioLook = () => [
  stop(
    '[data-tour="portfolio-figures"]',
    "Your investments",
    "This sample household has three accounts: a TFSA, an RRSP and a non-registered one. Up here: what they're worth now, today's change, and the gain so far.",
    "bottom",
  ),
  stop(
    '[data-tour="portfolio-chart"]',
    "Its value over time",
    "Every buy, sale and dividend, valued at each day's price. Show it by account or by holding, over any range.",
    "bottom",
  ),
  stop(
    '[data-tour="portfolio-details"]',
    "Holdings and activity",
    "Each holding with its gain (a name opens its own chart), and under Activity every deposit, buy and dividend.",
    "top",
  ),
];

// The assistant isn't in the sample (it only knows the user's own budget), so
// a small mock-up of a chat in the popover, styled in TourStyles.jsx
const assistantPreview = (intro) => `${intro} Anything you do with your budget, it can do for you, and it shows you each change first:
<span class="app-tour-preview" role="img" aria-label="A chat with the assistant: I spent 54.20 at Costco on groceries. It asks: Add 54 dollars 20 at Costco, from Groceries? With a button to approve it.">
  <strong>I spent 54.20 at Costco on groceries</strong>
  <span>Add $54.20 at Costco, from Groceries?</span>
  <span class="app-tour-preview-button">Approve</span>
</span>`;

// What the assistant's chat is doing (AssistantPanel.jsx says so on the
// page): "closed", "notice" (it says where questions go, and waits for an OK),
// "ready" (nothing asked yet), "replying", "asking" (a change
// waits for Approve or Deny), "answered" or "failed"; undefined before it loads
const chatData = () => document.querySelector('[data-tour="assistant-chat"]')?.dataset;
const chatState = () => chatData()?.chat;
// Whether "Ask before changes" is on (the setting in its header)
const asksFirst = () => chatData()?.asksFirst === "true";

// The public demo's button at the top (SampleBanner.jsx)
const demoWayOut = ({ storeApp }) =>
  storeApp
    ? "<strong>Leave</strong> (at the top) goes back to your list of budgets."
    : "When you'd like a budget of your own, <strong>Get it</strong> (at the top) shows how.";

// The pay tour's stop on the paydays, for the frequency chosen on the page
function paydaysText() {
  if (!document.querySelector('[data-tour="paydays"]'))
    return "Paid weekly, every two weeks, twice a month or monthly? Choose it here, and you can put in your next payday too. Anything else, and you're all set.";
  const payday = "Put in your next payday, and the app shows what's coming up.";
  return document.querySelector('[data-tour="extra-paycheque"]')
    ? `${payday} Now and then a month brings an <strong>extra paycheque</strong>. Call it a bonus, to use however you like, or count it in, so it helps with your bills all year. You can change your mind any time.`
    : payday;
}

// Each step's tour: where its page is, and its stops there (`listView` for
// cards on a narrow page, else a table)
const TOURS = {
  accounts: {
    page: ACCOUNTS_PAGE,
    // The user adds their first account with its balance while the tour
    // waits: in the grid's new row on a wide page, in the account dialog in
    // list view
    stops: ({ listView }) => {
      const side = listView ? "bottom" : "right";
      return [
        stop(
          '[data-tour="accounts-table"]',
          "Your accounts",
          "Every bank account, card or wallet you spend from lives here. Start with the one your pay lands in.",
          side,
        ),
        ...(listView
          ? []
          : [
              stop(
                '[role="columnheader"][data-field="startingBalance"]',
                "Starting Balance",
                "What's in the account today. That money becomes yours to budget.",
                "bottom",
              ),
            ]),
        stop(
          '[data-tour="accounts-table"]',
          "Add your first account",
          listView
            ? "Choose +, type its name (say, Chequing) and what's in it today, then choose Save."
            : "Choose Add Account and type its name (say, Chequing). Press Tab, type what's in it today, and press Enter.",
          side,
          { waitsFor: ({ progress }) => Boolean(progress?.hasBalance) },
        ),
        stop(
          '[data-tour="accounts-table"]',
          "All set 🎉",
          "Your first account is in, and its money is waiting in the <strong>Available to Budget</strong> envelope, ready to give out. Add the others the same way, whenever you like.",
          side,
        ),
      ];
    },
  },
  pay: {
    page: BUDGET_PAGE,
    // The user types their pay while the tour waits, then picks how often.
    // On a wide screen the popover sits to the left of the fields, so How
    // often stays in view under the pay; on a phone they're one column, and
    // it sits above
    stops: ({ menuIsDrawer }) => {
      const side = menuIsDrawer ? "top" : "left";
      return [
        stop(
          '[data-tour="pay"]',
          "Your pay",
          "Type your average paycheque, what lands in your account each payday, and press Enter.",
          side,
          { waitsFor: ({ progress }) => Boolean(progress?.hasPay) },
        ),
        stop(
          '[data-tour="frequency"]',
          "How often",
          "And how often it comes. Bi-Weekly is every two weeks, Semi-Monthly is twice a month.",
          side,
        ),
        // Below the frequency, which decides what is there: the next payday,
        // and for weekly and bi-weekly pay the month's extra paycheque
        stop('[data-tour="paydays"]', "Your paydays", paydaysText, side, { fallback: '[data-tour="frequency"]' }),
        stop(
          '[data-tour="monthly-income"]',
          "Monthly Income",
          "That's what you have to budget each month, worked out from your pay. Next, your envelopes share it out. 💸",
          menuIsDrawer ? "bottom" : "left",
        ),
      ];
    },
  },
  envelopes: {
    page: BUDGET_PAGE,
    // A new budget gets the starter envelopes first (at $0, on a choice), and
    // at the end the choice to keep them or start blank. In between, the user
    // adds one envelope of their own with a formula while the tour waits, and
    // To Allocate moves
    stops: ({ listView, menuIsDrawer, progress }) => {
      const withExamples = !progress?.hasEnvelopes;
      // The starter set this tour added (its undo step's data)
      let added = null;
      // To Allocate is docked on the right, or a strip above the table
      const toAllocateSide = menuIsDrawer ? "bottom" : "left";
      return [
        ...(withExamples
          ? [
              stop(
                BUDGET_TABLE,
                "Envelopes",
                "An envelope is a job for your money: rent, groceries, that trip. Want some common ones to start from? They come in at $0, so nothing changes until you fill them in.",
                listView ? "bottom" : "right",
                {
                  choices: [
                    {
                      label: "Add examples ✨",
                      onChoose: async ({ tour, revalidate }) => {
                        try {
                          added = await addStarterEnvelopes({ showRows: true });
                          revalidate?.();
                          tour.next();
                        } catch (error) {
                          console.warn("Couldn't add the starter envelopes:", error);
                          tour.end();
                        }
                      },
                    },
                  ],
                },
              ),
              stop(
                BUDGET_TABLE,
                "Here's what came in",
                "Groups and envelopes, all at $0. Rename, add or take out any of them: they're yours now.",
                listView ? "bottom" : "right",
              ),
            ]
          : []),
        stop(
          TO_ALLOCATE,
          "To Allocate in Budget",
          "Your monthly income, less what your envelopes take each month. Bring it close to $0 and every dollar has a job. A little left over is fine: that's your buffer.",
          toAllocateSide,
        ),
        listView
          ? stop(
              '[data-tour="card"]',
              "An envelope",
              "What it gets each time it's due is on the right. It can be an amount or a formula: <code>=INCOME()*0.3</code> is 30% of your monthly income.",
              "bottom",
              { fallback: '[data-tour="add-envelope"]' },
            )
          : stop(
              FIRST_BUDGET_CELL,
              "Budget",
              "What this envelope gets each time it's due. Type an amount, or a formula: <code>=INCOME()*0.3</code> is 30% of your monthly income, and <code>=1200/12</code> sets aside $100 a month toward a $1,200 bill.",
              "bottom",
            ),
        stop(
          BUDGET_TABLE,
          "Give three their amounts",
          `${listView ? "Choose an envelope, type its amount in Budget and choose Save." : "Choose an envelope's Budget, type its amount and press Enter."} Start with three you're sure of${withExamples ? ": 🏠 Rent, 🛒 Groceries and 📱 Phone, say" : ""}. A good guess will do.`,
          listView ? "bottom" : "right",
          { waitsFor: ({ progress }) => Boolean(progress?.hasBudgets) },
        ),
        stop(
          listView ? '[data-tour="add-envelope"]' : BUDGET_TABLE,
          "Make one of your own",
          listView
            ? "Choose + to add an envelope, name it (say, 💰 Savings), pick its Group and type its amount in Budget, then choose Save. Want a tenth of every paycheque? Type <code>=PAYCHECK()*0.1</code> and set Frequency to how often you're paid."
            : "Choose Add Envelope, name it (say, 💰 Savings), type its amount in Budget and press Enter. Want a tenth of every paycheque? Type <code>=PAYCHECK()*0.1</code> and set Frequency to how often you're paid.",
          listView ? "bottom" : "right",
          { waitsFor: oneMoreBudgeted() },
        ),
        stop(
          TO_ALLOCATE,
          "Watch it move",
          "To Allocate drops by what each envelope takes a month. Give the others their amounts the same way, now or later: an envelope at $0 gets nothing on payday.",
          toAllocateSide,
        ),
        ...(withExamples
          ? [
              stop(
                listView ? '[data-tour="card"]' : BUDGET_TABLE,
                "Keep the examples?",
                "The examples you haven't touched are still at $0. Keep them to fill in, or start blank: they go, and yours stay.",
                listView ? "bottom" : "right",
                {
                  choices: [
                    {
                      label: "Start blank",
                      onChoose: async ({ tour, revalidate }) => {
                        try {
                          if (added) await removeUntouchedStarter(added);
                        } catch (error) {
                          console.warn("Couldn't take out the starter envelopes:", error);
                        }
                        revalidate?.();
                        tour.next();
                      },
                    },
                    { label: "Keep these examples to fill in", onChoose: ({ tour }) => tour.next() },
                  ],
                },
              ),
            ]
          : []),
      ];
    },
  },
  gotPaid: {
    page: { menu: ENVELOPE_TRANSFER, name: "Envelope Transfer" },
    // The user taps Got Paid while the tour waits, and sees their envelopes
    // filled. Its text says what's in Available to Budget, when the page
    // has it (TourStyles.jsx). While no envelope has an amount Got Paid can't
    // do anything, so the tour offers to give them theirs first
    stops: ({ listView, progress }) => {
      const side = listView ? "bottom" : "right";
      const table = stop(
        ENVELOPE_TRANSFER_TABLE,
        "Envelope Transfer",
        "Every move of money between envelopes is a row here, so you can always see where it went.",
        side,
      );
      if (progress?.budgetedEnvelopes === 0)
        return [
          table,
          stop(
            '[data-tour="got-paid"]',
            "Amounts first",
            "On payday, Got Paid gives each envelope its share of your pay. Yours don't have an amount yet, so there's nothing for it to give. Let's fill in a few, then come back here.",
            "bottom",
            {
              choices: [
                { label: "Not now", onChoose: ({ tour }) => tour.end() },
                { label: "Give them amounts", onChoose: ({ tour }) => tour.start("envelopes") },
              ],
            },
          ),
        ];
      return [
        table,
        stop(
          '[data-tour="got-paid"]',
          "Got Paid",
          (context) =>
            nothingToMove(context)
              ? "Your envelopes already have all they need this month, so there's nothing to move right now. When they need more, choose Got Paid: it moves money from Available to Budget into each one."
              : `Here's the fun part. Choose Got Paid: it moves money from Available to Budget${context.available ? ` (${context.available} right now)` : ""} into your envelopes, each getting its share of one paycheque.`,
          "bottom",
          { waitsFor: (context) => Boolean(context.progress?.hasGotPaid) || nothingToMove(context) },
        ),
        stop(
          ENVELOPE_TRANSFER_TABLE,
          "Envelopes filled 🎉",
          "Each new row is one envelope getting its share of one paycheque. Choose Got Paid every payday and your envelopes keep up with your bills.",
          side,
        ),
        stop(
          '[data-tour="got-paid"]',
          "What's left over",
          ({ available }) =>
            `The rest stays in Available to Budget${available ? ` (${available})` : ""} until you give it a job. If you're paid more than once a month, choosing Got Paid again now fills the envelopes the rest of the way. Or keep it for next payday.`,
          "bottom",
          // A second Got Paid is the user's choice, after the tour
          { disableActiveInteraction: true },
        ),
      ];
    },
  },
  transactions: {
    page: { menu: TRANSACTIONS, name: "Transactions" },
    // The user adds their first transaction while the tour waits: in the
    // grid's new row on a wide page, in its dialog in list view
    stops: ({ listView, assistantEnabled }) => {
      const side = listView ? "bottom" : "right";
      return [
        ...(assistantEnabled
          ? [
              stop(
                '[data-tour="assistant"]',
                "The assistant",
                "Got a statement? The assistant can read a photo or file of it and add the transactions for you. For now, let's add one by hand.",
                "bottom",
              ),
            ]
          : []),
        stop(
          '[data-tour="transactions-table"]',
          "Transactions",
          "Everything you spend and earn, newest first. Each one comes out of an envelope (or goes into one).",
          side,
        ),
        stop(
          listView ? '[data-tour="add-transaction"]' : '[data-tour="transactions-table"]',
          "Add your first transaction",
          listView
            ? "Choose + and type 54.20. Spent is chosen already. Pick the store (say, Costco) as Vendor, an envelope (say, 🛒 Groceries) and your account, then choose Save."
            : "Choose Add row and type 54.20 in Amount: it counts as spent, and a + in front makes it money in. Pick an envelope (say, 🛒 Groceries), your account and the store (say, Costco) as Vendor, and press Enter.",
          listView ? "bottom" : side,
          { waitsFor: ({ progress }) => Boolean(progress?.hasTransactions) },
        ),
        stop(
          '[data-tour="transactions-table"]',
          "That's one 🎉",
          "Its envelope just went down by it. The Dashboard shows what's left in every envelope, so you know what you can still spend.",
          side,
        ),
      ];
    },
  },
  // One real request in the user's own budget, on whichever page they are:
  // the panel starts a new chat with the request typed (Assistant/useAssistantTour.js)
  assistant: {
    stops: ({ menuIsDrawer, assistantNotice }) => {
      // Beside the chat, which covers the whole page on a phone
      const beside = (onPhone) => (menuIsDrawer ? onPhone : "left");
      return onPage("Assistant", null, [
        stop(
          '[data-tour="assistant"]',
          "Meet the assistant ✨",
          "Anything you do with your budget, it can do for you: add a purchase, move money, change an envelope, fill them on payday. Open it, and let's try one.",
          "bottom",
          { goes: true, page: null },
        ),
        ...(assistantNotice
          ? [
              stop(
                '[data-tour="assistant-notice"]',
                "First, where your words go",
                "The assistant asks you once before it sends anything to the AI service that writes its answers. Happy with that? Choose OK, and we'll try it.",
                beside("top"),
                // Back comes here once the notice is gone
                { fallback: '[data-tour="assistant-composer"]', waitsFor: () => chatState() !== "notice" },
              ),
            ]
          : []),
        stop(
          '[data-tour="assistant-composer"]',
          "Just ask",
          () =>
            chatState() === "failed"
              ? "Hmm, it couldn't answer just now. Send it again, or skip this bit and ask it another time."
              : `Say it the way you'd say it to a person. Here's one to try, typed for you: send it.${asksFirst() ? " Nothing changes yet." : ""}`,
          beside("top"),
          { waitsFor: () => ["asking", "answered"].includes(chatState()) },
        ),
        stop(
          '[data-tour="assistant-approval"]',
          "You have the last word 👍",
          () =>
            chatState() === "asking"
              ? "It shows you the change first. <strong>Approve</strong> does it, <strong>Deny</strong> leaves everything as it was. Your pick."
              : "Nothing to approve right now. When you ask for a change, it shows you first and waits for your <strong>Approve</strong> (unless you turned off Ask before changes in its settings).",
          beside("bottom"),
          // An answer without a change, or Ask before changes is off: no card
          { fallback: '[data-tour="assistant-composer"]', waitsFor: () => chatState() !== "asking" },
        ),
        stop(
          '[data-tour="assistant-composer"]',
          "Now it's yours 🎉",
          `Changed your mind about something it did? Undo takes it back. Some things to ask next:
<span class="app-tour-preview">
  <span>“54.20 at Costco for groceries”</span>
  <span>“I got paid, fill my envelopes”</span>
  <span>“Raise Dining Out to $150 a month”</span>
  <span>“Add this receipt” (with a photo of it)</span>
</span>`,
          beside("top"),
        ),
      ]);
    },
  },
  theme: {
    page: { ...DISPLAY_PAGE, why: "to pick your colours" },
    stops: ({ menuIsDrawer }) => [
      stop(
        '[data-tour="colours"]',
        "Make it yours 🎨",
        "Choose a colour you like, or slide Hue and Depth to mix your own. The menu and the top bar wear it too. Play all you like: it saves as you go.",
        menuIsDrawer ? "top" : "right",
      ),
    ],
  },
  install: {
    stops: ({ menuIsDrawer, canInstall }) => {
      const where = canInstall ? (menuIsDrawer ? INSTALL.phone : INSTALL.desktop) : INSTALL.menu;
      return [
        stop(where.anchor, INSTALL.title, where.text, where.side, canInstall ? { installs: true } : undefined),
      ];
    },
  },
  // Demos on the sample budget (`sample`: the page it opens at; tour.js
  // reloads into it first). A look around, from the welcome
  around: {
    sample: "/",
    stops: (screen) => {
      const { menuIsDrawer, listView, demo } = screen;
      const side = listView ? "bottom" : "right";
      const transfersAdded = rowsAdded(ENVELOPE_TRANSFER_TABLE);
      return [
        ...onPage("Dashboard", "/", [
          stop(
            SAMPLE_BANNER,
            "A look around 👀",
            "This is a sample household's budget: a year of paydays, bills and groceries. Try anything you like: nothing here is saved.",
            "bottom",
          ),
          stop(
            '[data-tour="dashboard-table"]',
            "Your envelopes",
            "Every envelope, and what's left in each this month.",
            side,
          ),
          // The first envelope (after Available to Budget, ID 1, and its
          // group's heading)
          stop(
            '[data-tour="dashboard-table"] .MuiDataGrid-row:not(.tint-heading):not([data-id="1"])',
            "Every envelope",
            listView
              ? "Each card is an envelope: what's left to spend in it on the right (red if it went over), and this month's spending under its name."
              : "Each row is an envelope. Balance is what's left to spend in it, and Activity is this month's spending. Red means it went over.",
            "bottom",
          ),
        ]),
        ...onPage("Transactions", "/transactions", [
          ...goTo({ menu: TRANSACTIONS }, { ...screen, pathname: "/" }),
          stop(
            '[data-tour="transactions-table"]',
            "Every dollar in and out",
            "Newest first, each one out of an envelope (or into one). The tinted ones are still pending at the bank.",
            side,
          ),
        ]),
        ...onPage("Envelope Transfer", "/envelope-transfer", [
          // The menu was explained on the way to Transactions
          ...goTo({ menu: ENVELOPE_TRANSFER }, { menuIsDrawer, menuExplained: true, pathname: "/transactions" }),
          stop(
            ENVELOPE_TRANSFER_TABLE,
            "Envelope Transfer",
            "Every move of money between envelopes is a row here, so you can always see where it went.",
            side,
          ),
          stop(
            '[data-tour="got-paid"]',
            "Payday 💸",
            "On payday, Got Paid hands every envelope its share of the pay. Go on, choose it: nothing here is saved.",
            "bottom",
            // The sample has been paid before, so its progress can't tell:
            // the table gaining rows can (or it was chosen before the tour
            // got here, and nothing is left)
            { waitsFor: (context) => transfersAdded() || nothingToMove(context) },
          ),
          stop(
            ENVELOPE_TRANSFER_TABLE,
            "Envelopes filled",
            "Each new row is an envelope getting its share of the pay.",
            side,
          ),
          stop(
            SAMPLE_BANNER,
            "That's the tour!",
            demo
              ? `Feel free to explore: choose anything, nothing is saved, and a reload starts it fresh. ${demoWayOut(screen)} Or see a little more first: net worth, investments and reports.`
              : "Feel free to explore: choose anything, nothing is saved. When you're ready, <strong>Leave</strong> (at the top) takes you to your own budget, and Getting started walks you through it. You can come back any time from Settings › Display and updates. Or see a little more first: net worth, investments and reports.",
            "bottom",
            {
              choices: [
                { label: "I'm done", onChoose: ({ tour }) => tour.end() },
                { label: "Show me more", onChoose: ({ tour }) => tour.start("aroundMore") },
              ],
            },
          ),
        ]),
      ];
    },
  },
  // The look around's optional part: the pages that aren't needed to budget,
  // and the assistant if the user's own budget has it (the public demo always
  // shows its picture: the demo itself has none). The breathers and the
  // tour's list let the user leave out any of them
  aroundMore: {
    sample: "/",
    stops: (screen) => {
      const way = (menu, from) => goTo({ menu }, { ...screen, menuExplained: true, pathname: from });
      const last = stop(
        SAMPLE_BANNER,
        "Now you've seen it all 🎉",
        screen.demo
          ? `Stay and play as long as you like. ${demoWayOut(screen)}`
          : "Stay and play as long as you like. <strong>Leave</strong> (at the top) takes you to your own budget, and Settings › Display and updates brings you back here.",
        "bottom",
      );
      const showsAssistant = screen.ownAssistant || screen.demo;
      const preview = assistantPreview(
        screen.demo ? "There's an AI assistant too, if you want one. It isn't in this demo." : "Your own budget has an assistant.",
      );
      return [
        ...onPage("Account Reports", ACCOUNT_REPORTS.path, [
          ...way(ACCOUNT_REPORTS, screen.pathname),
          stop(
            '[data-tour="account-activity"]',
            "Money in and out",
            "What came into each account every month, above the line, and what went out, below it.",
            "bottom",
          ),
          stop(
            '[data-tour="account-balances"]',
            "Balances",
            "What each account held at the end of every month, so you can see your savings grow.",
            "top",
          ),
        ]),
        ...onPage("Net Worth", NET_WORTH.path, [...way(NET_WORTH, ACCOUNT_REPORTS.path), ...netWorthLook()]),
        ...onPage("Portfolio", PORTFOLIO.path, [
          ...way(PORTFOLIO, NET_WORTH.path),
          ...portfolioLook(),
          ...(showsAssistant ? [] : [last]),
        ]),
        // On whichever page the user is
        ...(showsAssistant
          ? onPage("Assistant", null, [stop(SAMPLE_BANNER, "Meet the assistant ✨", preview, "bottom"), last])
          : []),
      ];
    },
  },
  // Net Worth on the sample, then setting up yours (or not)
  netWorth: {
    sample: "/networth",
    page: { menu: NET_WORTH, name: "Net Worth" },
    stops: ({ listView }) => [
      ...netWorthLook(),
      stop(
        '[data-tour="net-worth-table"]',
        "Entries",
        "Bank accounts count by themselves. For the rest, an entry now and then says what it's worth that day.",
        listView ? "bottom" : "right",
      ),
      stop(
        '[data-tour="net-worth-add"]',
        "Track yours?",
        "It takes a minute: add what you own and owe, with what each is worth today.",
        "bottom",
        {
          // A sample entry isn't saved: the choices decide
          disableActiveInteraction: true,
          choices: [
            { label: "Maybe later", onChoose: ({ tour }) => tour.leaveSample("/") },
            {
              label: "Show me how to add mine",
              onChoose: ({ tour }) => tour.leaveSample(NET_WORTH.path, "netWorthSetUp"),
            },
          ],
        },
      ),
    ],
  },
  // Your first Net Worth entry, after the demo, on your own Net Worth page
  netWorthSetUp: {
    page: { menu: NET_WORTH, name: "Net Worth" },
    stops: ({ listView }) => [
      stop(
        '[data-tour="net-worth-items"]',
        "What you own and owe",
        "Each thing is an item: a house or an RRSP is an asset, a mortgage or a car loan a liability. You can make one as you add its first entry.",
        "bottom",
        // Its dialog would open under the tour's overlay: Next moves on
        { disableActiveInteraction: true },
      ),
      stop(
        listView ? '[data-tour="net-worth-add"]' : '[data-tour="net-worth-table"]',
        "Add your first entry",
        listView
          ? "Choose +, type what it's worth today, and under Item type its name (say, RRSP) and pick it as an asset. Then choose Save."
          : "Choose Add entry and type what it's worth today in Amount. Under Item, type its name (say, RRSP) and pick it as an asset, then press Enter.",
        listView ? "bottom" : "right",
        { waitsFor: ({ progress }) => Boolean(progress?.hasNetWorth) },
      ),
      stop(
        '[data-tour="net-worth-chart"]',
        "On the chart 🎉",
        "There it is. Add the rest the same way, and a new entry every month or so, and watch the line climb.",
        "bottom",
      ),
    ],
  },
  // The Portfolio on the sample, then setting up yours (or not)
  portfolio: {
    sample: "/portfolio",
    page: { menu: PORTFOLIO, name: "Portfolio" },
    stops: () => [
      ...portfolioLook(),
      stop(
        '[data-tour="portfolio-activity"]',
        "Track yours?",
        "Add your investment account and what you bought, and the prices fill in by themselves every day.",
        "top",
        {
          // Nothing new is saved in the sample: the choices decide
          disableActiveInteraction: true,
          choices: [
            { label: "Maybe later", onChoose: ({ tour }) => tour.leaveSample("/") },
            {
              label: "Show me how to add mine",
              onChoose: ({ tour }) => tour.leaveSample(`/settings/${ACCOUNTS_PAGE.section.path}`, "portfolioSetUp"),
            },
          ],
        },
      ),
    ],
  },
  // Your investment account, after the demo, in Settings > Accounts (its
  // type can't change once saved, so the Type comes first, and a plain
  // account added by mistake is noticed); then the Portfolio, which shows in
  // the menu once it exists, and its first activity; then, if wanted, the
  // account's funding envelope back in Settings > Accounts
  portfolioSetUp: {
    stops: (screen) => {
      const { menuIsDrawer, listView } = screen;
      // The budget accounts there were when the tour started
      const budgetAccounts = screen.progress?.budgetAccounts;
      const howToAdd = listView
        ? "Choose +, name it (say, TFSA), choose Investment, then Save."
        : "Choose Add Account and name it (say, TFSA). Set its Type to Investment, then press Enter.";
      const portfolioLink = goTo({ menu: PORTFOLIO }, { menuIsDrawer, menuExplained: true, pathname: "/settings/accounts" });
      return [
        ...onPage("Accounts", "/settings/accounts", [
          ...goTo(ACCOUNTS_PAGE, screen),
          ...(listView
            ? []
            : [
                stop(
                  '[role="columnheader"][data-field="accountType"]',
                  "The Type first",
                  "Set the Type to Investment. An account's type can't change once it's saved.",
                  "bottom",
                ),
              ]),
          stop(
            listView ? '[data-tour="add-account"]' : '[data-tour="accounts-table"]',
            "Add your investment account",
            ({ progress }) =>
              budgetAccounts !== undefined && progress?.budgetAccounts > budgetAccounts
                ? `That one went in as a plain account. Take it back with Undo at the top (or Delete on the account), then add it again: ${howToAdd}`
                : howToAdd,
            listView ? "bottom" : "right",
            { waitsFor: ({ hasInvestments }) => Boolean(hasInvestments) },
          ),
        ]),
        ...onPage("Portfolio", "/portfolio", [
          ...portfolioLink.slice(0, -1),
          {
            ...portfolioLink.at(-1),
            popover: {
              ...portfolioLink.at(-1).popover,
              description: "Your investment account added <strong>Portfolio</strong> to the menu. Choose it to set it up.",
            },
          },
          stop(
            '[data-tour="portfolio-activity"]',
            "What you have in it",
            "Choose Activity, then Add activity: a deposit first (the money you put in), then a buy (what you bought with it). The prices fill in by themselves every day. 📈",
            "bottom",
            { waitsFor: ({ progress }) => Boolean(progress?.hasPortfolio) },
          ),
          stop(
            '[data-tour="portfolio-figures"]',
            "Link an envelope?",
            "Setting money aside for investing in a budget envelope? Make it this account's funding envelope: what goes in and out of it then counts as the account's deposits and withdrawals, so you don't type them twice.",
            "bottom",
            {
              choices: [
                { label: "I'm done for now", onChoose: ({ tour }) => tour.end() },
                { label: "Show me", onChoose: ({ tour }) => tour.next() },
              ],
            },
          ),
        ]),
        ...onPage("Funding envelope", "/settings/accounts", [
          ...goTo(ACCOUNTS_PAGE, { menuIsDrawer, menuExplained: true, pathname: "/portfolio" }),
          listView
            ? stop(
                '[data-tour="accounts-table"]',
                "Funding envelope",
                "Open your investment account and choose Funding envelope, then pick the envelope.",
                "bottom",
              )
            : stop(
                '[data-tour="accounts-table"] [aria-label="Funding envelope"]',
                "Funding envelope",
                "Choose Funding envelope on your investment account's row, then pick the envelope.",
                "left",
                { opens: true },
              ),
        ]),
      ];
    },
  },
  invite: {
    page: USERS_PAGE,
    // Shows the way and what the other person sees; it doesn't make anyone
    // invite (its Done ticks the step off, tour.js)
    stops: ({ menuIsDrawer }) => {
      const side = menuIsDrawer ? "bottom" : "right";
      return [
        stop(
          '[data-tour="invite"]',
          "Invite someone",
          "Budgeting with someone? Invite makes a one-time link that gives them their own account, sharing this budget with you.",
          side,
          // Its dialog would open with the tour still at this stop: the next
          // stop's tap opens it and ends the tour
          { disableActiveInteraction: true },
        ),
        stop(
          '[data-tour="invite"]',
          "What they'll see 👀",
          `${INVITE_PREVIEW}Choose Invite someone when you're ready. The link works once, for a day.`,
          side,
          { opens: true },
        ),
      ];
    },
  },
  updates: {
    page: { ...DISPLAY_PAGE, why: "to turn on automatic updates" },
    stops: () => [
      stop(
        '[data-tour="auto-update"]',
        "Automatic updates",
        "Switch this on and new versions install themselves overnight, right after a backup. If one won't start, it rolls back on its own.",
        "bottom",
      ),
    ],
  },
};

/** Whether a step has a tour */
export const hasTour = (stepId) => stepId in TOURS;

/** The page of the sample budget a step's tour runs on (a demo), or null */
export const tourSample = (stepId) => TOURS[stepId]?.sample ?? null;

// The address of a tour's page (`page` of TOURS)
const pathOf = ({ menu, section }) => (section ? `/settings/${section.path}` : menu.path);

// Stops on one page, a part of the tour named `name` (its button lists the
// parts): the page's own stops are at `path`; the way there keeps its own
// (the menu is on every page, Settings' list at /settings)
const onPage = (name, path, stops) =>
  stops.map((one) => ({ ...one, part: name, page: one.goes ? one.page : path }));

/**
 * The parts of a tour, one per page, in order, for its button's list:
 * `{ name, start, end, first, last }`: its stops from `start` to `end` (the
 * way there and the breather included), and its page's own first and last.
 */
export function tourParts(stops) {
  const parts = [];
  stops.forEach((one, index) => {
    if (!one.part) return;
    let part = parts.at(-1);
    if (part?.name !== one.part) {
      part = { name: one.part, start: index, first: null, last: null };
      parts.push(part);
    }
    part.end = index;
    if (!one.goes && !one.breather) {
      part.first ??= index;
      part.last = index;
    }
  });
  return parts;
}

/**
 * Where Back goes from a stop (tour.js): the stop before it, but from a
 * page's own stop past the links that got there and the breather before
 * them, to the last stop of the page before (null: nowhere, the tour's first
 * stop or only links before it).
 */
export function backFrom(stops, index) {
  if (stops[index].goes || stops[index].breather) return index > 0 ? index - 1 : null;
  for (let before = index - 1; before >= 0; before--)
    if (!stops[before].goes && !stops[before].breather) return before;
  return null;
}

// The first link of the way that a link stop is on (another stop is its own)
export function wayStart(stops, index) {
  let start = index;
  while (stops[start].goes && stops[start - 1]?.goes) start--;
  return start;
}

/**
 * The stop to carry on at after a pause at `index`, for a user on `pathname`:
 * after a breather the next page, else the same stop. A way to a page starts
 * at its first link, but the user may have gone there (or part of the way) by
 * themselves meanwhile: then it carries on from there.
 */
export function resumeAt(stops, index, pathname) {
  const from = stops[index].breather ? index + 1 : index;
  if (!stops[from].goes) return from;
  const start = wayStart(stops, from);
  const arrival = stops.findIndex((one, at) => at > from && !one.goes);
  for (let at = arrival; at > start; at--) if (stops[at].page === pathname) return at;
  return start;
}

// The tour's button (TourPanel.jsx), which a breather points at
const TOUR_BUTTON = '[data-tour="tour-button"]';

// A breather after a page's last stop, before the next page: the user looks
// around while the tour pauses (its button then offers the next page), or
// carries straight on.
// Not after a stop that asked something of the user (a waiting stop, a
// choice): they are in the middle of a task, and it carries on
function withBreathers(stops) {
  return stops.flatMap((one, index) => {
    const next = stops[index + 1];
    if (!next?.part || !one.part || next.part === one.part || one.waitsFor || one.choices) return [one];
    return [
      one,
      stop(
        TOUR_BUTTON,
        "Have a look around",
        `Take your time here, then choose Next: ${next.part}, down here. Or continue the tour right away.`,
        "top",
        { breather: true, next: next.part, part: one.part, page: one.page },
      ),
    ];
  });
}

/**
 * The stops of a step's tour, each with its page (`page`, the address it
 * shows at; null for the menu, which is on every page) and its part
 * (`part`, the page's name in the tour's list), with a breather between
 * pages.
 *
 * @param {string} stepId - a checklist step's ID (gettingStartedSteps.js), or one of
 *   the tours reached another way: `around` (the welcome), `aroundMore` (after
 *   it), `netWorthSetUp` and `portfolioSetUp` (after their demos)
 * @param {object} screen
 * @param {boolean} screen.menuIsDrawer - the window is below `sm`, where the
 *   menu is a drawer that the top bar's button opens
 * @param {boolean} screen.listView - the page is below LIST_VIEW_BREAKPOINT,
 *   where grids show cards
 * @param {string} screen.pathname - the page the user is on
 * @param {boolean} [screen.canInstall] - the browser offered its install
 *   prompt and it is still waiting (the install tour)
 * @param {boolean} [screen.assistantEnabled] - the assistant is on (the
 *   transactions tour points at its button)
 * @param {boolean} [screen.ownAssistant] - in the sample budget: the user's own
 *   budget has the assistant (the look around's optional part shows it)
 * @param {boolean} [screen.demo] - the public demo, which has no budget to go back to
 * @param {boolean} [screen.storeApp] - the site shows in the store app
 * @param {boolean} [screen.assistantNotice] - the assistant will first say where
 *   questions go (SendNotice.jsx): this browser hasn't agreed to it yet
 * @param {object} [screen.progress] - the setup progress as the tour starts
 *   (the envelopes tour offers the starter set only to a budget without
 *   envelopes of its own)
 */
export function tourStops(stepId, screen) {
  const tour = TOURS[stepId];
  if (!tour) throw new Error(`No tour for "${stepId}".`);
  const stops = tour.page
    ? onPage(tour.page.name, pathOf(tour.page), [...goTo(tour.page, screen), ...tour.stops(screen)])
    : tour.stops(screen);
  return withBreathers(stops);
}
