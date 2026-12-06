// The getting-started tours as data (plans: docs/features/getting-started-tour.md,
// docs/plans/getting-started-round-2.md): for each checklist step, the stops
// that show how to get to its page (the menu, then a Settings section) and
// where to look on it. Pure: tour.js turns the stops into a driver.js tour,
// and the tests read them.
//
// A stop is a driver.js step: `element` is a CSS selector, always a
// `data-tour` attribute or MUI's own `data-field` on a column header, and
// `popover` its title and text. Ours on top:
//   goes   a link: Next taps it for the user, and tapping it moves on too
//   opens  the element opens something over the page (a dialog, a new row):
//          it is the tour's last stop, and tapping it ends the tour
//   waitsFor  the user's turn: `({ progress }) => boolean`, where `progress`
//          is the main loader's `setupProgress` (GET /api/setup-progress).
//          The stop shows "Your turn" and pulses its element, which stays
//          usable (dialogs and their menus open above the tour, which steps
//          aside meanwhile); Next makes way for Skip this bit. It is checked
//          when the stop shows, after every save (the loader reads the
//          progress again) and when the page changes, so it may look at the
//          page too; once true, a tick, and the tour moves on by itself (or
//          finishes, on the last stop). A stop whose condition already holds
//          moves on at once
//   choices  `[{ label, onChoose }]`: buttons in place of Next and Done (the
//          last is the main one). `onChoose({ tour })` decides what follows:
//          `tour.next()` moves on (or finishes), `tour.end()` ends the tour
//          (not as done), `tour.start(stepId)` starts that step's tour
//   fallback  a selector used when `element` isn't on the page (list view's
//          first card on an empty list: the page's Add button instead)
//   disableActiveInteraction  (driver.js's own) the element can't be tapped
//   installs  the browser's own install prompt shows with the popover, which
//          says what to choose in it (tour.js); Done only closes the popover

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
 * for a Settings section, the section in Settings' list. None when the user
 * is already there; only the section when Settings' list is open.
 */
function goTo({ menu, name, section }, { menuIsDrawer, pathname }) {
  const path = section ? `/settings/${section.path}` : menu.path;
  if (pathname === path) return [];

  const stops = [];
  if (!(section && pathname === "/settings")) {
    if (menuIsDrawer)
      stops.push(stop('[data-tour="menu"]', "The menu", "Tap ☰ to open the menu.", "bottom", { goes: true }));
    // The docked menu may show icons only (the Fold's inner screen), so the
    // text names the icon
    const where = section
      ? `${name} is in ${menu.name}`
      : `${capitalised(menu.icon)} is ${menu.name}`;
    stops.push(
      stop(
        `[data-tour="menu-${menu.tour}"]`,
        menu.name,
        menuIsDrawer
          ? `Every page is in this menu.${section ? ` ${where}.` : ""}`
          : `Every page is in the menu on the left. ${where}${section ? ` (${menu.icon})` : ""}.`,
        "right",
        { goes: true },
      ),
    );
  }
  if (section)
    stops.push(
      stop(
        `[data-tour="settings-${section.path}"]`,
        section.title,
        `Settings lists its sections here; ${section.title} is under ${section.group}.`,
        "right",
        { goes: true },
      ),
    );
  return stops;
}

const capitalised = (text) => text[0].toUpperCase() + text.slice(1);

// The menu's pages that tours go through (`tour` is the sidebar link's
// `data-tour` name, `path` the address, `icon` what its icon looks like)
const SETTINGS = { name: "Settings", tour: "settings", path: "/settings", icon: "the gear" };
const TRANSACTIONS = {
  name: "Transactions",
  tour: "transactions",
  path: "/transactions",
  icon: "the two arrows",
};
const ENVELOPE_TRANSFER = {
  name: "Envelope Transfer",
  tour: "envelope-transfer",
  path: "/envelope-transfer",
  icon: "the envelope with an arrow",
};
const NET_WORTH = {
  name: "Net Worth",
  tour: "net-worth",
  path: "/networth",
  icon: "the stacked bars",
};

// Settings sections (the titles and groups of Pages/Settings/sections.jsx)
const ACCOUNTS_PAGE = {
  menu: SETTINGS,
  name: "Accounts",
  section: { path: "accounts", title: "Accounts", group: "Budget" },
};
const BUDGET_PAGE = {
  menu: SETTINGS,
  name: "Budget Config",
  section: { path: "budget", title: "Budget Config", group: "Budget" },
};
const USERS_PAGE = {
  menu: SETTINGS,
  name: "Users and passkeys",
  section: { path: "users", title: "Users and passkeys", group: "Household" },
};
const DISPLAY_PAGE = {
  menu: SETTINGS,
  name: "Display and updates",
  section: { path: "display", title: "Display and updates", group: "This app" },
};

// The install tour has no page: its one popover sits where the browser shows
// its own install UI, which a tour can't highlight, and shows at the same time
// as the browser's install prompt (tour.js). tour.js puts a 1px anchor
// at each spot (`data-tour` below). The texts follow Chrome's wording and are
// easy to change here. Desktop: Chrome's "Install app" box at the top centre
// just under the address bar, and the install icon at the right end of the
// address bar. Phone: the sheet that slides up from the bottom (to match a
// screenshot of Chrome's on the Fold).
const INSTALL = {
  title: "Install the app",
  desktop: {
    anchor: '[data-tour="browser-top"]',
    side: "bottom",
    text: "Chrome is asking now: choose Install in its box at the top of the window. Later, the install icon at the right end of the address bar does the same.",
  },
  phone: {
    anchor: '[data-tour="browser-bottom"]',
    side: "top",
    text: "Chrome is asking now: choose Install in the sheet that slid up from the bottom.",
  },
  // The browser has no install prompt to show (it was used, or the browser
  // offers none): point at its menu instead
  menu: {
    anchor: '[data-tour="browser-menu"]',
    side: "bottom",
    text: "Open your browser's ⋮ menu and choose Install app (on a phone: Add to Home screen).",
  },
};

// Each step's tour: where its page is, and its stops there (`listView` for
// cards on a narrow page, else a table)
const TOURS = {
  accounts: {
    page: ACCOUNTS_PAGE,
    // Ends with the user adding their first account with a balance: in the
    // grid's new row on a wide page, in the account dialog in list view
    stops: ({ listView }) => [
      stop(
        '[data-tour="accounts-table"]',
        "Your accounts",
        "Each bank account and card you budget from. Rename or delete the ones you don't need.",
        listView ? "bottom" : "right",
      ),
      ...(listView
        ? []
        : [
            stop(
              '[role="columnheader"][data-field="startingBalance"]',
              "Starting Balance",
              "Type each account's balance today. That money goes to Available to Budget.",
              "bottom",
            ),
          ]),
      stop(
        '[data-tour="accounts-table"]',
        "Add your first account",
        listView
          ? "Tap + (Add Account), type its name and today's balance, and tap Save."
          : "Choose Add Account, type its name and today's balance, and press Enter.",
        listView ? "bottom" : "right",
        { waitsFor: ({ progress }) => Boolean(progress?.hasBalance) },
      ),
      stop(
        '[data-tour="accounts-table"]',
        "All set 🎉",
        "Your first account is in, and its balance is in Available to Budget. Add the rest the same way.",
        listView ? "bottom" : "right",
      ),
    ],
  },
  pay: {
    page: BUDGET_PAGE,
    stops: () => [
      stop('[data-tour="pay"]', "Your pay", "Your average paycheque. Type it here.", "bottom"),
      stop(
        '[data-tour="frequency"]',
        "How often",
        "Weekly, every two weeks, twice a month or monthly.",
        "bottom",
      ),
      stop(
        '[data-tour="monthly-income"]',
        "Monthly Income",
        "What you have to budget each month, worked out from the two.",
        "bottom",
      ),
    ],
  },
  envelopes: {
    page: BUDGET_PAGE,
    stops: ({ listView }) => [
      stop(
        '[data-tour="to-allocate"]',
        "To Allocate in Budget",
        "Your monthly income less what the envelopes take. Bring it to $0.",
        "bottom",
      ),
      ...(listView
        ? [
            stop(
              '[data-tour="card"]',
              "An envelope",
              "Tap an envelope to give it its amount, or Add Envelope to make one.",
              "bottom",
              { opens: true, fallback: '[data-tour="add-envelope"]' },
            ),
          ]
        : [
            stop(
              '[role="columnheader"][data-field="categoryBudgetFormula"]',
              "Budget",
              "Each envelope's amount for its frequency. A formula works too, like =1200/2.",
              "bottom",
            ),
            stop(
              '[data-tour="add-envelope"]',
              "Add Envelope",
              "Add your own; groups keep them in order.",
              "bottom",
              { opens: true },
            ),
          ]),
    ],
  },
  gotPaid: {
    page: { menu: ENVELOPE_TRANSFER, name: "Envelope Transfer" },
    stops: ({ listView }) => [
      stop(
        '[data-tour="envelope-transfer-table"]',
        "Envelope Transfer",
        "Money moving between envelopes. Got Paid adds a row per envelope.",
        listView ? "bottom" : "right",
      ),
      stop(
        '[data-tour="got-paid"]',
        "Got Paid",
        "Tap it each payday: it moves your pay into every envelope.",
        "bottom",
        { opens: true },
      ),
    ],
  },
  transactions: {
    page: { menu: TRANSACTIONS, name: "Transactions" },
    stops: ({ listView, assistantEnabled }) => [
      ...(assistantEnabled
        ? [
            stop(
              '[data-tour="assistant"]',
              "The assistant",
              "It can read a statement and add the transactions for you.",
              "bottom",
            ),
          ]
        : []),
      stop(
        '[data-tour="transactions-table"]',
        "Transactions",
        "Everything you spend and earn, newest first.",
        listView ? "bottom" : "right",
      ),
      stop('[data-tour="add-transaction"]', "Add", "Add one by hand.", "bottom", { opens: true }),
    ],
  },
  theme: {
    page: DISPLAY_PAGE,
    stops: () => [
      stop(
        '[data-tour="colours"]',
        "Make it yours",
        "Pick your accent colour here, and whether the side panels and the dark top bar wear it too.",
        "bottom",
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
  netWorth: {
    page: { menu: NET_WORTH, name: "Net Worth" },
    stops: () => [
      stop('[data-tour="net-worth-items"]', "Items", "First list what you own and owe here.", "bottom", {
        // Its dialog would open under the tour's overlay: Next moves on
        disableActiveInteraction: true,
      }),
      stop(
        '[data-tour="net-worth-add"]',
        "Add entry",
        "Then each month, add an entry with their values.",
        "bottom",
        { opens: true },
      ),
    ],
  },
  portfolio: {
    page: ACCOUNTS_PAGE,
    stops: () => [
      stop(
        '[data-tour="add-account"]',
        "Add Account",
        "Add an investment account and turn on Investment. Portfolio then shows in the menu.",
        "bottom",
        { opens: true },
      ),
    ],
  },
  invite: {
    page: USERS_PAGE,
    stops: () => [
      stop(
        '[data-tour="invite"]',
        "Invite someone",
        "Makes a one-time link for someone in your household. They make their own passkey.",
        "bottom",
        { opens: true },
      ),
    ],
  },
  updates: {
    page: DISPLAY_PAGE,
    stops: () => [
      stop(
        '[data-tour="auto-update"]',
        "Automatic updates",
        "New versions install at night, after a backup.",
        "bottom",
      ),
    ],
  },
};

/** Whether a step has a tour */
export const hasTour = (stepId) => stepId in TOURS;

/**
 * The stops of a step's tour.
 *
 * @param {string} stepId - a checklist step's ID (gettingStartedSteps.js)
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
 */
export function tourStops(stepId, screen) {
  const tour = TOURS[stepId];
  if (!tour) throw new Error(`No tour for "${stepId}".`);
  return [...(tour.page ? goTo(tour.page, screen) : []), ...tour.stops(screen)];
}
