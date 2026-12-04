// The getting-started tours as data (plan: docs/plans/getting-started-tour.md):
// for each checklist step, the stops that show how to get to its page (the
// menu, then a Settings section) and where to look on it. Pure: tour.js
// turns the stops into a driver.js tour, and the tests read them.
//
// A stop is a driver.js step: `element` is a CSS selector, always a
// `data-tour` attribute or MUI's own `data-field` on a column header, and
// `popover` its title and text. Ours on top:
//   goes   a link: Next taps it for the user, and tapping it moves on too
//   opens  the element opens something over the page (a dialog, a new row):
//          it is the tour's last stop, and tapping it ends the tour, so the
//          dialog isn't under the tour's overlay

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
      stops.push({
        element: '[data-tour="menu"]',
        popover: { title: "The menu", description: "Tap ☰ to open the menu.", side: "bottom" },
        goes: true,
      });
    stops.push({
      element: `[data-tour="menu-${menu.tour}"]`,
      popover: {
        title: menu.name,
        description: menuIsDrawer
          ? `Every page is in this menu. ${name} is in ${menu.name}.`
          : // The docked menu may show icons only (the Fold's inner screen)
            `Every page is in the menu on the left. ${name} is in ${menu.name} (${menu.icon}).`,
        side: "right",
      },
      goes: true,
    });
  }
  if (section)
    stops.push({
      element: `[data-tour="settings-${section.path}"]`,
      popover: {
        title: section.title,
        description: `Settings lists its sections here; ${section.title} is under ${section.group}.`,
        side: "right",
      },
      goes: true,
    });
  return stops;
}

const SETTINGS = { name: "Settings", tour: "settings", path: "/settings", icon: "the gear" };

// Each step's tour: where its page is, and its stops there (`wide` for a
// table, `cards` for list view on a narrow page)
const TOURS = {
  accounts: {
    page: {
      menu: SETTINGS,
      name: "Accounts",
      section: { path: "accounts", title: "Accounts", group: "Budget" },
    },
    stops: ({ listView }) => [
      {
        element: '[data-tour="accounts-table"]',
        popover: {
          title: "Your accounts",
          description:
            "Each bank account and card you budget from. Rename or delete the ones you don't need.",
          side: listView ? "bottom" : "right",
        },
      },
      ...(listView
        ? [
            {
              element: '[data-tour="card"]',
              popover: {
                title: "An account",
                description: "Tap an account to give it today's balance.",
                side: "bottom",
              },
              opens: true,
            },
          ]
        : [
            {
              element: '[role="columnheader"][data-field="startingBalance"]',
              popover: {
                title: "Starting Balance",
                description:
                  "Type each account's balance today. That money goes to Available to Budget.",
                side: "bottom",
              },
            },
            {
              element: '[data-tour="add-account"]',
              popover: {
                title: "Add Account",
                description: "Add any account the list doesn't have yet.",
                side: "bottom",
              },
              opens: true,
            },
          ]),
    ],
  },
};

/** Whether a step has a tour yet */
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
 */
export function tourStops(stepId, screen) {
  const tour = TOURS[stepId];
  if (!tour) throw new Error(`No tour for "${stepId}".`);
  return [...goTo(tour.page, screen), ...tour.stops(screen)];
}
