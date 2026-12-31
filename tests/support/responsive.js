// Helpers shared by the responsive specs (responsive-layout.spec.js and
// responsive-screens.spec.js): the pages to visit, how to tell each has
// finished loading, how to open the navigation, and how to measure layout.
const { expect } = require("@playwright/test");

// The grid's header row is in its own rowgroup, so match the first row with cells
const firstDataRow = (page) =>
  page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
// Budget Config numbers its rows (A1 notation), so a name may follow a number
const row = (page, name) => page.getByRole("row", { name: new RegExp(`^(\\d+ )?${name}\\b`) });
const monthHeading = (page) => page.getByRole("heading", { name: "December 2022" });
// The chart SVG is aria-hidden; MUI X exposes it through a status region instead
const chartSvgs = (page) =>
  page.getByRole("main").getByRole("img", { includeHidden: true }).filter({ hasText: "Month" });

// Every page of the app. `ready` waits for content only that page has (the
// previous page stays up while a client-side navigation loads), so
// measurements are taken after the loader data has rendered.
// The open Settings section's title (Layout/SettingsLayout.jsx)
const settingsTitle = (page, name) => page.getByRole("heading", { name, level: 2, exact: true });
const PAGES = [
  {
    name: "dashboard",
    path: "/",
    ready: async (page) => {
      await expect(monthHeading(page)).toBeVisible();
      await expect(row(page, "Available to Budget")).toBeVisible();
    },
  },
  {
    name: "transactions",
    path: "/transactions",
    // "Mon, Dec 19, 2022" in the grid, "Dec 19" on a card (list view)
    ready: (page) => expect(firstDataRow(page)).toContainText(/Dec 19/),
  },
  {
    name: "calendar",
    path: "/bills",
    ready: async (page) => {
      await expect(page.getByRole("region", { name: "Next 30 days" })).toBeVisible();
      await expect(page.getByRole("grid").getByText(/1,200/)).toBeVisible();
    },
  },
  {
    name: "envelope-transfer",
    path: "/envelope-transfer",
    // "Thu, Dec 01, 2022" in the grid, "Dec 1" on a card (list view)
    ready: (page) => expect(firstDataRow(page)).toContainText(/Dec 0?1\b/),
  },
  {
    name: "net-worth",
    path: "/networth",
    charts: 1,
    ready: async (page) => {
      await expect(monthHeading(page)).toBeVisible();
      await expect(chartSvgs(page)).toHaveCount(1);
      await expect(firstDataRow(page)).toContainText("$455,000.00");
    },
  },
  {
    name: "portfolio",
    path: "/portfolio",
    // "XEQT.TO iShares ..." in the holdings grid, "XEQT.TO · TFSA" on a card
    ready: (page) => expect(row(page, "XEQT.TO").first()).toBeVisible(),
  },
  {
    name: "spending",
    path: "/reports/spending",
    ready: async (page) => {
      await expect(monthHeading(page)).toBeVisible();
      await expect(page.getByRole("link", { name: /^Housing/ })).toContainText("$1,280.00");
    },
  },
  {
    name: "account-reports",
    path: "/reports/account",
    charts: 2,
    ready: async (page) => {
      await expect(monthHeading(page)).toBeVisible();
      await expect(chartSvgs(page)).toHaveCount(2);
    },
  },
  {
    name: "settings-budget",
    path: "/settings/budget",
    ready: async (page) => {
      await expect(settingsTitle(page, "Budget Config")).toBeVisible();
      await expect(row(page, "Rent")).toContainText("$1,200.00");
    },
  },
  {
    name: "settings-accounts",
    path: "/settings/accounts",
    ready: async (page) => {
      await expect(settingsTitle(page, "Accounts")).toBeVisible();
      await expect(row(page, "Old Credit Card")).toBeVisible();
    },
  },
  {
    name: "settings-vendors",
    path: "/settings/vendors",
    ready: async (page) => {
      await expect(settingsTitle(page, "Vendors")).toBeVisible();
      await expect(row(page, "FreshMart")).toBeVisible();
    },
  },
  {
    name: "settings-net-worth",
    path: "/settings/net-worth",
    ready: async (page) => {
      await expect(settingsTitle(page, "Net Worth")).toBeVisible();
      await expect(page.getByRole("group", { name: "Mortgage", exact: true })).toBeVisible();
    },
  },
  {
    name: "settings-users",
    path: "/settings/users",
    ready: async (page) => {
      await expect(settingsTitle(page, "Users and passkeys")).toBeVisible();
      await expect(page.getByText("No open links.")).toBeVisible();
    },
  },
  {
    name: "settings-display",
    path: "/settings/display",
    ready: async (page) => {
      await expect(settingsTitle(page, "Display and updates")).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Row density" })).toBeVisible();
    },
  },
  {
    name: "error-404",
    path: "/does-not-exist",
    ready: (page) => expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible(),
  },
];

// Loads the page, or moves to it within the running app when the page is
// already showing it (a full load takes about 2s in the dev server). Moves like
// following a link: the router handles a popstate event for the new location.
async function openPage(page, pageDef) {
  if (/^https?:/.test(page.url())) {
    // Close anything a previous check left open, like a drawer or menu, and
    // forget its pointer, focus and scroll, which would show in screenshots
    await page.keyboard.press("Escape");
    await page.mouse.move(0, 0);
    await page.evaluate((path) => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, pageDef.path);
  } else await page.goto(pageDef.path);
  await pageDef.ready(page);
}

// Taps on touch devices and clicks otherwise. Both fail if something else
// covers the target, which is how "reachable" is checked.
function press(locator, device) {
  return device.touch ? locator.tap() : locator.click();
}

// The navigation links are always in the page on tablets and wider (an icon
// strip when collapsed) but only while open in the phone drawer
function openNavigation(page, device) {
  return press(page.getByRole("button", { name: "toggle sidebar" }), device);
}

// Measures how the page sits in the viewport. Run it after the layout has
// settled (see settledLayout).
function measureLayout() {
  const doc = document.documentElement;
  const main = document.querySelector("main");
  const viewportWidth = window.innerWidth;

  // Elements that stick out of the right edge and aren't clipped by a
  // scrolling container of their own (a data grid scrolls internally). Only
  // used to explain a failure.
  const clipsOverflow = (element) => {
    for (let ancestor = element.parentElement; ancestor && ancestor !== main && ancestor !== document.body; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (style.position === "fixed") return true;
      if (["auto", "scroll", "hidden", "clip"].includes(style.overflowX)) return true;
    }
    return false;
  };
  const offenders = [];
  for (const element of main?.querySelectorAll("*") ?? []) {
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.right <= viewportWidth + 1) continue;
    if (getComputedStyle(element).visibility === "hidden" || clipsOverflow(element)) continue;
    const label = (element.getAttribute("aria-label") || element.textContent || "").trim().slice(0, 30);
    offenders.push(`${element.tagName.toLowerCase()}.${String(element.className).split(" ")[0]} "${label}" right=${Math.round(rect.right)}`);
  }

  return {
    viewportWidth,
    documentWidth: doc.scrollWidth,
    // <main> clips what is wider than it (overflow-x: clip), so content wider
    // than the screen could hide in there without the document ever scrolling
    mainWidth: main?.clientWidth ?? 0,
    mainScrollWidth: main?.scrollWidth ?? 0,
    offenders: offenders.slice(0, 6),
  };
}

// Measurements once two reads 100ms apart agree: grids and charts size
// themselves after the first render
async function settledLayout(page) {
  let previous;
  for (let attempt = 0; attempt < 30; attempt++) {
    const current = JSON.stringify(await page.evaluate(measureLayout));
    if (current === previous) break;
    previous = current;
    await page.waitForTimeout(100);
  }
  return JSON.parse(previous);
}

// An element's box once it has stopped moving, e.g. after a drawer has slid in
async function settledBox(locator) {
  let previous;
  for (let attempt = 0; attempt < 30; attempt++) {
    const current = JSON.stringify(await locator.boundingBox());
    if (current === previous) break;
    previous = current;
    await locator.page().waitForTimeout(100);
  }
  return JSON.parse(previous);
}

module.exports = {
  PAGES,
  firstDataRow,
  row,
  monthHeading,
  chartSvgs,
  openPage,
  press,
  openNavigation,
  measureLayout,
  settledLayout,
  settledBox,
};
