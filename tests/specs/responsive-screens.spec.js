// Screenshot baselines of every page and of the main overlays (navigation,
// envelope balances, dialogs, a row in edit mode) on the author's three
// screens: the Galaxy Z Fold 7 cover and inner screens as an installed app
// (the full-screen heights), and a desktop browser. One "screens-<device>"
// project each (support/devices.cjs).
//
// They record the layout as it is, defects included, so later layout work shows
// up as a reviewable screenshot diff. Files are screenshots/<spec>/<device>/;
// refresh them after an intentional change with `yarn test:update`.
// Pages are captured full-page; overlays only show the screen, as the user sees them.
//
// Loading the app takes about 2s, so the page shots share one page per project
// and move between pages by client-side navigation (see sharedPageTest). Those
// tests close their dialogs and menus before they end. The shots that change
// the app's own state (a toggled sidebar, a row in edit mode, being signed out)
// each load it afresh.
const { test, sharedPageTest, expect } = require("../support/test");
const { PAGES, row, openPage, press, openNavigation } = require("../support/responsive");
const { fakeGettingStartedUser } = require("../support/gettingStartedUser");
const { putDeviceCopies } = require("../support/deviceCopies");
const { enterSampleBudget, RELOADED } = require("../support/sampleBudget");

const deviceOf = (testInfo) => testInfo.project.metadata.device;
const pageDef = (name) => PAGES.find((candidate) => candidate.name === name);

// Soft, so one changed overlay doesn't stop the rest of the test being compared
// The getting-started checklist grows open with MUI's Grow, which ends on a
// timer rather than on the transition's end: until then its panel is drawn
// as `scale(1)` (once Playwright has finished the transition), which moved
// the text inside it by a pixel now and then. Grow sets `none` when done.
async function checklistOpened(checklist) {
  const grown = checklist.locator("xpath=ancestor::*[contains(@style, 'transform')][1]");
  await expect.poll(() => grown.evaluate((element) => element.style.transform)).toBe("none");
}

// A tour's popover fades in with a CSS animation (driver.js's
// animate-fade-in, which reduced motion doesn't stop); wait for it to end
async function tourPopoverShown(page, title) {
  const popover = page.getByRole("dialog", { name: title, exact: true });
  await expect(popover).toBeVisible();
  await expect
    .poll(() =>
      popover.evaluate((element) => element.getAnimations().filter((a) => a.playState !== "finished").length),
    )
    .toBe(0);
}

function expectScreenshot(page, testInfo, name, options) {
  return expect.soft(page).toHaveScreenshot([deviceOf(testInfo).name, `${name}.png`], options);
}

// Text snapshots only where the structure differs from the desktop's. Grids
// are left out: only the columns in view are rendered, so their tree depends
// on the screen.
async function expectAria(locator, testInfo, name) {
  await expect(async () => {
    // The sidebar's version changes with every release
    const aria = (await locator.ariaSnapshot()).replace(/\bv\d+\.\d+\.\d+/, "v0.0.0");
    expect(aria).toMatchSnapshot([deviceOf(testInfo).name, `${name}-aria.yml`]);
  }).toPass({ timeout: 5_000 });
}

// Breakpoints in the app: the left sidebar starts open from 1200px and the
// right one (envelope balances) from 1050px
const LEFT_SIDEBAR_OPEN_FROM = 1200;
const RIGHT_SIDEBAR_OPEN_FROM = 1050;
// Under 600px the left sidebar is a drawer over the page
const LEFT_SIDEBAR_IS_DRAWER_BELOW = 600;

sharedPageTest("dashboard", { tag: "@dashboard" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("dashboard"));
  await expectScreenshot(page, testInfo, "dashboard", { fullPage: true });
  // Below the right sidebar's breakpoint the account balances sit above the grid
  if (device.width < RIGHT_SIDEBAR_OPEN_FROM)
    await expectAria(page.getByRole("main").getByRole("list"), testInfo, "dashboard-accounts");

  await press(page.getByRole("button", { name: "Choose month" }), device);
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  await expectScreenshot(page, testInfo, "month-picker");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Today" })).toBeHidden();

  await press(page.getByRole("button", { name: "account of current user" }), device);
  await expect(page.getByRole("menuitem", { name: "Logout" })).toBeVisible();
  await expectScreenshot(page, testInfo, "account-menu");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem", { name: "Logout" })).toBeHidden();
});

sharedPageTest("transactions", { tag: "@transactions" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("transactions"));
  await expectScreenshot(page, testInfo, "transactions", { fullPage: true });
});

sharedPageTest("envelope-transfer", { tag: "@envelope-transfer" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("envelope-transfer"));
  await expectScreenshot(page, testInfo, "envelope-transfer", { fullPage: true });
});

sharedPageTest("net-worth", { tag: "@net-worth" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("net-worth"));
  await expectScreenshot(page, testInfo, "net-worth", { fullPage: true });

  await press(page.getByRole("main").getByRole("button", { name: "Settings" }), device);
  const settings = page.getByRole("dialog", { name: "Net worth settings" });
  await expect(settings).toBeVisible();
  await expectScreenshot(page, testInfo, "net-worth-settings");

  // Asking to delete an item only confirms; nothing is deleted
  await press(settings.getByRole("button", { name: "Delete Home" }), device);
  const confirm = page.getByRole("dialog", { name: "Delete Home?" });
  await expect(confirm).toBeVisible();
  await expectScreenshot(page, testInfo, "net-worth-delete-item");

  await press(confirm.getByRole("button", { name: "Cancel" }), device);
  await expect(confirm).toBeHidden();
  await press(settings.getByRole("button", { name: "Close" }), device);
  await expect(settings).toBeHidden();
});

sharedPageTest("calendar", { tag: "@calendar" }, async ({ page }, testInfo) => {
  // The seed has suggestions off
  await page.route("**/api/suggestion", (route) => route.fulfill({ json: { daysAhead: 14, refusals: [] } }));
  await openPage(page, pageDef("calendar"));
  await expectScreenshot(page, testInfo, "calendar", { fullPage: true });
});

sharedPageTest("portfolio", { tag: "@portfolio" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("portfolio"));
  await expectScreenshot(page, testInfo, "portfolio", { fullPage: true });

  // The activity grid, scrolled into view. (A full-page capture of it makes
  // MUI X log an empty-width error on the inner screen: the capture resizes
  // the page while the grid has just been mounted.)
  const activityTab = page.getByRole("tab", { name: /^Activity/ });
  await press(activityTab, device);
  // Holdings has an AAPL row too, and stays up until the tab has switched
  await expect(page.getByRole("button", { name: "Add activity" })).toBeVisible();
  await expect(page.getByRole("row", { name: /AAPL/ }).first()).toBeVisible();
  await activityTab.scrollIntoViewIfNeeded();
  await expectScreenshot(page, testInfo, "portfolio-activity");
});

sharedPageTest("spending", { tag: "@spending" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("spending"));
  await expectScreenshot(page, testInfo, "spending", { fullPage: true });
});

sharedPageTest("account-reports", { tag: "@account-reports" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("account-reports"));
  await expectScreenshot(page, testInfo, "account-reports", { fullPage: true });
});

sharedPageTest("settings-budget", { tag: "@settings" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("settings-budget"));
  await expectScreenshot(page, testInfo, "settings-budget", { fullPage: true });

  // Under 600px envelopes are cards, edited in a dialog
  if (device.width < LIST_VIEW_BELOW) {
    await press(row(page, "Rent"), device);
    const editDialog = page.getByRole("dialog", { name: "Edit envelope" });
    await expect(editDialog.getByRole("textbox", { name: "Name" })).toHaveValue("Rent");
    await expectScreenshot(page, testInfo, "settings-budget-edit-dialog");
    await press(editDialog.getByRole("button", { name: "Cancel" }), device);
    await expect(editDialog).toBeHidden();
  }
});

sharedPageTest("settings-accounts", { tag: "@settings" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("settings-accounts"));
  await expectScreenshot(page, testInfo, "settings-accounts", { fullPage: true });

  // Under 600px accounts are cards, edited in a dialog
  if (device.width < LIST_VIEW_BELOW) {
    await press(row(page, "TFSA"), device);
    const editDialog = page.getByRole("dialog", { name: "Edit account" });
    await expect(editDialog.getByRole("textbox", { name: "Name" })).toHaveValue("TFSA");
    await expectScreenshot(page, testInfo, "settings-accounts-edit-dialog");
    await press(editDialog.getByRole("button", { name: "Cancel" }), device);
    await expect(editDialog).toBeHidden();
    // The grid's delete action is a card's dialog there; the warning is the same
    await press(row(page, "Chequing"), device);
    await press(editDialog.getByRole("button", { name: "Delete account" }), device);
  } else {
    // An account with a balance asks first; nothing is deleted
    await press(row(page, "Chequing").getByRole("button", { name: "Delete" }), device);
  }
  const warning = page.getByRole("dialog", { name: "Account Has Balance" });
  await expect(warning).toBeVisible();
  // The row's Delete icon fades with hover: the mouse is still on it
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "settings-accounts-delete-warning");
  await press(warning.getByRole("button", { name: "Cancel" }), device);
  await expect(warning).toBeHidden();
});

sharedPageTest("settings-vendors", { tag: "@settings" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("settings-vendors"));
  await expectScreenshot(page, testInfo, "settings-vendors", { fullPage: true });
});

sharedPageTest("settings-net-worth", { tag: ["@settings", "@net-worth"] }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("settings-net-worth"));
  await expectScreenshot(page, testInfo, "settings-net-worth", { fullPage: true });
});

sharedPageTest("settings-display", { tag: "@settings" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("settings-display"));
  await expectScreenshot(page, testInfo, "settings-display", { fullPage: true });
});

// The form sections that lay their blocks out in two columns on a wide page:
// a desktop baseline each (Display and updates has one above, on every device)
for (const [name, path, title] of [
  ["settings-users", "/settings/users", "Users and passkeys"],
  ["settings-assistant", "/settings/assistant", "Assistant"],
  ["settings-backups", "/settings/backups", "Backups"],
]) {
  sharedPageTest(`${name}-two-columns`, { tag: "@settings" }, async ({ page }, testInfo) => {
    test.skip(deviceOf(testInfo).name !== "desktop", "a baseline for the two-column layout");
    await openPage(page, {
      path,
      ready: (page) => expect(page.getByRole("heading", { name: title, level: 2 })).toBeVisible(),
    });
    await expectScreenshot(page, testInfo, `${name}-columns`, { fullPage: true });
  });
}

// Settings' own page on the Fold is its list of sections; on the desktop it
// opens Budget Config beside the list (settings-budget)
sharedPageTest("settings-list", { tag: "@settings" }, async ({ page }, testInfo) => {
  test.skip(deviceOf(testInfo).name === "desktop", "the desktop opens Budget Config");
  await openPage(page, {
    path: "/settings",
    ready: (page) => expect(page.getByRole("heading", { name: "Settings", level: 2 })).toBeVisible(),
  });
  await expectScreenshot(page, testInfo, "settings-list", { fullPage: true });
});

// Dark mode in a user's colours (teal, tinted panels, the accent top bar),
// the only dark baseline. The user row is faked, so nothing is saved for the
// other read-only tests; the inner screen adds nothing the cover doesn't show.
test.describe("dark mode in a user's colours", () => {
  test.use({ colorScheme: "dark" });
  test("dashboard", { tag: "@settings" }, async ({ page }, testInfo) => {
    test.skip(deviceOf(testInfo).name === "inner", "covered by the cover and desktop screens");
    await page.route(/\/api\/user$/, async (route) => {
      const response = await route.fetch();
      const [user] = await response.json();
      await route.fulfill({
        response,
        json: [{ ...user, userThemeAccent: "teal", userThemePanels: "tinted", userThemeTopBar: "accent" }],
      });
    });
    await openPage(page, pageDef("dashboard"));
    await expectScreenshot(page, testInfo, "dashboard-dark-colours", { fullPage: true });
  });
});

// The getting-started checklist and its button in the dark scheme (desktop
// only: the same checklist everywhere)
test.describe("dark mode, default colours", () => {
  test.use({ colorScheme: "dark" });
  test("getting started checklist", { tag: "@getting-started" }, async ({ page }, testInfo) => {
    test.skip(deviceOf(testInfo).name !== "desktop", "the same checklist on every screen");
    const progress = {
      hasAccount: true,
      hasBalance: true,
      hasPay: false,
      hasEnvelopes: false,
      hasBudgets: false,
      hasGotPaid: false,
    };
    await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
    await fakeGettingStartedUser(page);
    await openPage(page, pageDef("dashboard"));
    await press(page.getByRole("button", { name: "Getting started, 1 of 5 done" }), deviceOf(testInfo));
    await expect(page.getByRole("dialog", { name: "Getting started" })).toBeVisible();
    await checklistOpened(page.getByRole("dialog", { name: "Getting started" }));
    await page.mouse.move(0, 0);
    await expectScreenshot(page, testInfo, "getting-started-dark");
  });
});

// Privacy mode: every amount is $•••• (Privacy/privacyMode.js). Turned on in
// this browser's storage before the app loads, so the other tests' pages
// stay as they are.
test.describe("privacy mode", { tag: "@layout" }, () => {
  test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem("privacyMode", "1")));

  test("dashboard", { tag: "@dashboard" }, async ({ page }, testInfo) => {
    await openPage(page, pageDef("dashboard"));
    await expect(page.getByRole("button", { name: "Show amounts" })).toBeVisible();
    await expectScreenshot(page, testInfo, "privacy-dashboard", { fullPage: true });
  });

  test("portfolio", { tag: "@portfolio" }, async ({ page }, testInfo) => {
    await openPage(page, pageDef("portfolio"));
    await expect(page.getByRole("button", { name: "Show amounts" })).toBeVisible();
    await expectScreenshot(page, testInfo, "privacy-portfolio", { fullPage: true });
  });
});

// The sample budget's banner above a page, and a full-height table that
// makes room for it
test.describe("sample budget", { tag: "@sample-budget" }, () => {
  test.beforeEach(({ page }) => enterSampleBudget(page));

  test("dashboard", async ({ page }, testInfo) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    await expect(row(page, "Groceries")).toBeVisible();
    await expectScreenshot(page, testInfo, "sample-dashboard", { fullPage: true });
  });

  test("transactions", async ({ page }, testInfo) => {
    await page.goto("/transactions");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await expectScreenshot(page, testInfo, "sample-transactions");
  });
});

sharedPageTest("error-404", { tag: "@layout" }, async ({ page }, testInfo) => {
  await openPage(page, pageDef("error-404"));
  await expectScreenshot(page, testInfo, "error-404", { fullPage: true });
});

test("navigation sidebar", { tag: "@layout" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("dashboard"));

  // Pressing the menu button flips the sidebar from its starting state
  const startsOpen = device.width >= LEFT_SIDEBAR_OPEN_FROM;
  await openNavigation(page, device);
  await expectScreenshot(page, testInfo, startsOpen ? "nav-collapsed" : "nav-open");
  if (device.width < LEFT_SIDEBAR_IS_DRAWER_BELOW)
    await expectAria(page.locator(".MuiDrawer-paper"), testInfo, "nav-open");
});

test("envelope balances sidebar", { tag: "@layout" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("transactions"));

  // Open on wide screens, a drawer on narrow ones
  const startsOpen = device.width >= RIGHT_SIDEBAR_OPEN_FROM;
  const envelopes = page.getByRole("heading", { name: "Envelopes" });
  await press(page.getByRole("button", { name: "Envelope balances" }), device);
  if (startsOpen) await expect(envelopes).toBeHidden();
  else await expect(envelopes).toBeVisible();
  await expectScreenshot(page, testInfo, startsOpen ? "envelopes-closed" : "envelopes-open");
});

// Under 600px the grid is a list of cards and rows are edited in a dialog
const LIST_VIEW_BELOW = 600;

// What linking an envelope would do; nothing is saved
sharedPageTest("portfolio holding", { tag: "@portfolio" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("portfolio"));
  // A phone's card opens it (list view); wider grids have the symbol as a link
  const holdings = page.getByRole("grid").first();
  const card = holdings.getByText("XEQT.TO · RRSP");
  const opener = (await card.count())
    ? card
    : holdings.getByRole("link", { name: "XEQT.TO" }).first();
  await press(opener, device);
  await expect(page.getByRole("heading", { name: "XEQT.TO" })).toBeVisible();
  await expect(page.locator(".MuiChartsSurface-root")).toBeVisible();
  await expectScreenshot(page, testInfo, "portfolio-holding");
  await press(page.getByRole("link", { name: "All holdings" }), device);
  await expect(page.getByRole("heading", { name: "XEQT.TO" })).toHaveCount(0);
});

test("funding envelope dialog", { tag: "@portfolio" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("settings-accounts"));
  if (device.width < LIST_VIEW_BELOW) {
    await press(row(page, "TFSA"), device);
    await press(
      page.getByRole("dialog", { name: "Edit account" }).getByRole("button", { name: "Funding envelope" }),
      device,
    );
  } else {
    await press(row(page, "TFSA").getByRole("button", { name: "Funding envelope" }), device);
  }
  const dialog = page.getByRole("dialog", { name: "Funding envelope: TFSA" });
  await dialog.getByRole("combobox", { name: "Envelope" }).selectOption({ label: "Groceries" });
  await expect(dialog.getByRole("button", { name: "Confirm link" })).toBeEnabled();
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "funding-envelope-dialog");
});

// The assistant is a drawer beside the page, a full-screen dialog under 600px
test("assistant panel", { tag: "@assistant" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("dashboard"));
  await press(page.getByRole("button", { name: "Open assistant" }), device);
  const panel =
    device.width < LIST_VIEW_BELOW
      ? page.getByRole("dialog", { name: "Assistant" })
      : page.getByRole("complementary", { name: "Assistant" });
  await expect(panel).toBeVisible();
  await expectScreenshot(page, testInfo, "assistant-empty");

  await panel.getByRole("textbox").fill("What are my accounts?");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText(/The lookup returned \d+ item/)).toBeVisible();
  // The reply's token counts (under it and in the header) arrive with the end of the stream
  await expect(panel.getByText("10 in · 10 out")).toHaveCount(2);
  await expectScreenshot(page, testInfo, "assistant-answer");

  // Leave the shared page as it was found
  await press(panel.getByRole("button", { name: "New chat" }), device);
  await press(panel.getByRole("button", { name: "Close assistant" }), device);
  await expect(panel).toBeHidden();
});

// The getting-started checklist, opened from its button on an unfinished
// budget (the seed is set up, so the progress is answered as a budget with
// accounts and its pay and nothing else: the envelopes step, with its three
// buttons)
test("getting started checklist", { tag: "@getting-started" }, async ({ page }, testInfo) => {
  const progress = {
    hasAccount: true,
    hasBalance: true,
    hasPay: true,
    hasEnvelopes: false,
    hasBudgets: false,
    hasGotPaid: false,
  };
  await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
  await fakeGettingStartedUser(page);
  await openPage(page, pageDef("dashboard"));
  await press(page.getByRole("button", { name: "Getting started, 2 of 5 done" }), deviceOf(testInfo));
  const checklist = page.getByRole("dialog", { name: "Getting started" });
  await expect(checklist.getByRole("button", { name: "Add starter envelopes" })).toBeVisible();
  await checklistOpened(checklist);
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "getting-started");

  // Another page (the checklist has no links): it stays open in its corner,
  // clear of the pay fields; on a phone it closes, leaving its round button
  await openPage(page, pageDef("settings-budget"));
  await expect(page).toHaveURL(/\/settings\/budget$/);
  await expect(page.getByRole("heading", { name: "Budget Config" })).toBeVisible();
  if (deviceOf(testInfo).width >= LIST_VIEW_BELOW) await expect(checklist).toBeVisible();
  else {
    await expect(checklist).toBeHidden();
    // Scrolled to the end, the page's paging clears the button
    await page.evaluate(() => {
      for (const element of [document.scrollingElement, document.querySelector("main")])
        element.scrollTop = element.scrollHeight;
    });
  }
  // The button adds no room at the end of a wider page, so Budget Config,
  // whose table fills the window beside the docked pay, doesn't scroll
  if (deviceOf(testInfo).name === "desktop") {
    const scrolls = await page.evaluate(() =>
      [document.scrollingElement, document.querySelector("main")].some(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    );
    expect(scrolls).toBe(false);
  }
});

// The pay tour's pay stop on Budget Config (where the tour ends up from the
// Dashboard), in the light scheme on each screen and in the dark one on the
// inner screen. Reduced motion, since driver.js times its moves with
// Date.now(), which the fixed clock stops.
async function payTourScreenshot(page, testInfo, name) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const progress = {
    hasAccount: true,
    hasBalance: true,
    hasPay: false,
    hasEnvelopes: false,
    hasBudgets: false,
    hasGotPaid: false,
  };
  await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
  await fakeGettingStartedUser(page);
  await openPage(page, pageDef("settings-budget"));
  await press(page.getByRole("button", { name: "Getting started, 1 of 5 done" }), deviceOf(testInfo));
  const checklist = page.getByRole("dialog", { name: "Getting started" });
  await checklistOpened(checklist);
  await checklist.getByRole("button", { name: "Show me" }).click();
  await tourPopoverShown(page, "Your pay");
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, name);
}

test("getting started tour", { tag: "@getting-started" }, async ({ page }, testInfo) => {
  await payTourScreenshot(page, testInfo, "getting-started-tour");
});

test.describe("dark mode, tour", () => {
  test.use({ colorScheme: "dark" });
  test("getting started tour", { tag: "@getting-started" }, async ({ page }, testInfo) => {
    test.skip(deviceOf(testInfo).name !== "inner", "the popover's colours, once");
    await payTourScreenshot(page, testInfo, "getting-started-tour-dark");
  });
});

// The envelopes tour of a new budget on Budget Config: a real envelope's
// Budget cell with a formula in the text (a card on a phone), and the choice
// to keep the examples or start blank at its end. The examples are faked
// (one envelope in a group of its own); the user's own envelope is skipped.
test("getting started tour: envelopes", { tag: "@getting-started" }, async ({ page }, testInfo) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const progress = { hasAccount: true, hasBalance: true, hasPay: true, hasEnvelopes: false, hasBudgets: false, hasGotPaid: false };
  await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
  await page.route("**/api/category/starter", (route) => {
    progress.hasEnvelopes = true;
    return route.fulfill({
      json: {
        groups: [{ catGroupID: 901, catGroupName: "Housing" }],
        envelopes: [
          {
            categoryID: 901,
            categoryName: "🏠 Rent or Mortgage",
            catGroupID: 901,
            categoryBudget: 0,
            categoryBudgetFormula: null,
            categoryHidden: false,
            timeOpID: 2,
          },
        ],
      },
    });
  });
  await fakeGettingStartedUser(page);
  await openPage(page, pageDef("settings-budget"));
  await press(page.getByRole("button", { name: "Getting started, 2 of 5 done" }), deviceOf(testInfo));
  const checklist = page.getByRole("dialog", { name: "Getting started" });
  await checklistOpened(checklist);
  await checklist.getByRole("button", { name: "Show me" }).click();
  await page.getByRole("dialog", { name: "Envelopes", exact: true }).getByRole("button", { name: "Add examples ✨" }).click();
  await page.getByRole("dialog", { name: "Here's what came in" }).getByRole("button", { name: "Next" }).click();
  await page.getByRole("dialog", { name: "To Allocate in Budget" }).getByRole("button", { name: "Next" }).click();
  const formula = deviceOf(testInfo).width < LIST_VIEW_BELOW ? "An envelope" : "Budget";
  await tourPopoverShown(page, formula);
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "getting-started-tour-formula");

  await page.getByRole("dialog", { name: formula, exact: true }).getByRole("button", { name: "Next" }).click();
  await page.getByRole("dialog", { name: "Give three their amounts" }).getByRole("button", { name: "Skip this bit" }).click();
  await page.getByRole("dialog", { name: "Make one of your own" }).getByRole("button", { name: "Skip this bit" }).click();
  await page.getByRole("dialog", { name: "Watch it move" }).getByRole("button", { name: "Next" }).click();
  await tourPopoverShown(page, "Keep the examples?");
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "getting-started-tour-keep-examples");
  // Leave nothing behind: Keep ends the tour, and nothing was saved
  await page.getByRole("dialog", { name: "Keep the examples?" }).getByRole("button", { name: "Keep these examples to fill in" }).click();
});

// The invite tour's second stop on Settings > Users: a small picture of the
// page the link opens, beside the Invite button
test("getting started tour: invite", { tag: "@getting-started" }, async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const progress = {
    hasAccount: true,
    hasBalance: true,
    hasPay: true,
    hasEnvelopes: true,
    hasBudgets: true,
    hasGotPaid: true,
    hasTransactions: true,
    hasNetWorth: true,
    hasPortfolio: true,
    hasHousehold: false,
    appInstalled: true,
    inviteToured: false,
    skipped: [],
  };
  await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
  await fakeGettingStartedUser(page);
  await openPage(page, pageDef("settings-users"));
  await press(page.getByRole("button", { name: /^Optional steps, \d of \d done$/ }), deviceOf(testInfo));
  const checklist = page.getByRole("dialog", { name: /^You're set up/ });
  await checklistOpened(checklist);
  await checklist.getByRole("tab", { name: "Invite someone" }).click();
  await page.getByRole("dialog", { name: "Invite someone", exact: true }).getByRole("button", { name: "Next" }).click();
  await tourPopoverShown(page, "What they'll see 👀");
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "getting-started-tour-invite");
  await page.keyboard.press("Escape");
});

// The demos on the sample budget, and the set-up tours that follow them,
// started as the checklist leaves them for the page load (tour.js). Each
// stop is saved for review in the test's output (`<prefix>-<n>.png`); one
// key stop per tour is a baseline
const SET_UP_PROGRESS = {
  hasAccount: true,
  hasBalance: true,
  hasPay: true,
  hasEnvelopes: true,
  hasBudgets: true,
  hasGotPaid: true,
  hasTransactions: true,
  hasNetWorth: true,
  hasPortfolio: true,
  hasHousehold: true,
  appInstalled: true,
  inviteToured: true,
  skipped: [],
};
async function openTourAfterLoad(page, stepId, path) {
  await page.addInitScript((id) => {
    if (sessionStorage.getItem("tourAfterReloadTest")) return;
    sessionStorage.setItem("tourAfterReloadTest", "1");
    sessionStorage.setItem("tourAfterReload", id);
  }, stepId);
  await page.goto(path);
}

// Every stop up to the one titled `last`, each saved for review
async function shootEachStop(page, testInfo, prefix, last) {
  const progress = page.locator(".driver-popover .driver-popover-progress-text");
  for (let n = 1; ; n++) {
    const title = await page.locator(".driver-popover .driver-popover-title").textContent();
    await tourPopoverShown(page, title);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath(`${prefix}-${n}.png`) });
    if (title === last) return;
    // A link stop has no Next: the user follows the link (one that opens
    // the menu moves on once the drawer is open: wait for the next stop
    // before reading its title). At the end of a page the tour's button
    // goes on
    const shown = await progress.textContent();
    const next = page.getByRole("dialog", { name: title, exact: true }).getByRole("button", { name: "Next", exact: true });
    if (title === "Have a look around") await page.locator('[data-tour="tour-button"]').click();
    else if (await next.count()) await next.click();
    else await page.locator(".driver-active-element").click();
    await expect(progress).not.toHaveText(shown);
  }
}

test.describe("getting started demos", { tag: ["@getting-started", "@sample-budget"] }, () => {
  test.use({ reducedMotion: "reduce" });

  test("look around", async ({ page }, testInfo) => {
    test.slow();
    await enterSampleBudget(page);
    await openTourAfterLoad(page, "around", "/");
    await tourPopoverShown(page, "A look around 👀");
    await page.getByRole("dialog", { name: "A look around 👀" }).getByRole("button", { name: "Next" }).click();
    await tourPopoverShown(page, "Your envelopes");
    await page.getByRole("dialog", { name: "Your envelopes" }).getByRole("button", { name: "Next" }).click();
    await tourPopoverShown(page, "Every envelope");
    await page.mouse.move(0, 0);
    await expectScreenshot(page, testInfo, "getting-started-demo-around");
    // Got Paid waits for the user: shootEachStop chooses it
    await shootEachStop(page, testInfo, "around", "That's the tour!");
  });

  test("net worth", async ({ page }, testInfo) => {
    await enterSampleBudget(page);
    await openTourAfterLoad(page, "netWorth", "/networth");
    await shootEachStop(page, testInfo, "net-worth", "Track yours?");
    await expectScreenshot(page, testInfo, "getting-started-demo-net-worth");
  });

  test("portfolio", async ({ page }, testInfo) => {
    await enterSampleBudget(page);
    await openTourAfterLoad(page, "portfolio", "/portfolio");
    await shootEachStop(page, testInfo, "portfolio", "Track yours?");
    await expectScreenshot(page, testInfo, "getting-started-demo-portfolio");
  });

  // Back in the user's own budget (the seed's), with the step not done yet
  test("net worth set-up", async ({ page }, testInfo) => {
    await page.route("**/api/setup-progress", (route) =>
      route.fulfill({ json: { ...SET_UP_PROGRESS, hasNetWorth: false } }),
    );
    await fakeGettingStartedUser(page);
    await openTourAfterLoad(page, "netWorthSetUp", "/networth");
    await shootEachStop(page, testInfo, "net-worth-set-up", "Add your first entry");
    await expectScreenshot(page, testInfo, "getting-started-set-up-net-worth");
  });

  // The seed has investment accounts and the progress an activity: every
  // waiting stop is done, and waits for Next
  test("portfolio set-up", async ({ page }, testInfo) => {
    await page.route("**/api/setup-progress", (route) =>
      route.fulfill({ json: { ...SET_UP_PROGRESS, hasPortfolio: true } }),
    );
    await fakeGettingStartedUser(page);
    await openTourAfterLoad(page, "portfolioSetUp", "/settings/accounts");
    await expect(page.locator(".driver-popover")).toBeVisible(RELOADED);
    await shootEachStop(page, testInfo, "portfolio-set-up", "Link an envelope?");
  });
});

// The checklist once set up, opened from its button (the seed's set-up
// budget has every optional step done or skipped, so the progress is
// answered: Net Worth done, the invite crossed off, the assistant's step open)
test("getting started: you're set up", { tag: "@getting-started" }, async ({ page }, testInfo) => {
  const progress = {
    hasAccount: true,
    hasBalance: true,
    hasPay: true,
    hasEnvelopes: true,
    hasBudgets: true,
    hasGotPaid: true,
    hasTransactions: true,
    hasNetWorth: true,
    hasPortfolio: false,
    hasHousehold: false,
    appInstalled: false,
    inviteToured: false,
    skipped: ["invite"],
  };
  await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
  await fakeGettingStartedUser(page);
  await openPage(page, pageDef("dashboard"));
  await press(page.getByRole("button", { name: "Optional steps, 2 of 6 done" }), deviceOf(testInfo));
  const checklist = page.getByRole("dialog", { name: /^You're set up/ });
  await expect(checklist.getByRole("tab", { name: "Make it yours" })).toBeVisible();
  await expect(checklist.getByRole("checkbox", { name: "Cross off Invite someone" })).toBeChecked();
  await expect(checklist.getByRole("checkbox", { name: "Track your net worth (done)" })).toBeDisabled();
  await checklistOpened(checklist);
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "getting-started-set-up");
});

// The welcome, before the checklist first opens (a budget with nothing done,
// for a user who hasn't answered it), and for someone invited into a budget
// that's already set up (two buttons, not three)
for (const [name, progress] of [
  ["getting-started-welcome", { hasAccount: false, hasBalance: false, hasPay: false, hasEnvelopes: false, hasBudgets: false, hasGotPaid: false }],
  [
    "getting-started-welcome-invited",
    {
      hasAccount: true,
      hasBalance: true,
      hasPay: true,
      hasEnvelopes: true,
      hasBudgets: true,
      hasGotPaid: true,
      hasTransactions: true,
      skipped: [],
    },
  ],
]) {
  test(name, { tag: "@getting-started" }, async ({ page }, testInfo) => {
    await page.route("**/api/setup-progress", (route) => route.fulfill({ json: progress }));
    await fakeGettingStartedUser(page, { userWelcomed: false });
    // Not openPage: it waits for the page's heading, which the dialog hides
    await page.goto("/");
    const welcome = page.getByRole("dialog", { name: /^Welcome to Open Envelopes/ });
    await expect(welcome).toBeVisible();
    // The dialog fades in
    await expect
      .poll(() => welcome.evaluate((element) => element.closest(".MuiDialog-root").getAnimations({ subtree: true }).length))
      .toBe(0);
    await page.mouse.move(0, 0);
    await expectScreenshot(page, testInfo, name);
  });
}

test("transactions row in edit mode", { tag: "@transactions" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("transactions"));

  if (device.width < LIST_VIEW_BELOW) {
    // Adding opens an empty dialog; tapping a card opens it with the row
    await press(page.getByRole("button", { name: "add row" }), device);
    const addDialog = page.getByRole("dialog", { name: "Add transaction" });
    await expect(addDialog).toBeVisible();
    await expect(addDialog.getByRole("textbox", { name: "Amount" })).toBeVisible();
    await expectScreenshot(page, testInfo, "transactions-add-dialog");
    await press(addDialog.getByRole("button", { name: "Cancel" }), device);
    await expect(addDialog).toBeHidden();

    await press(page.locator('[role="row"][data-id="31"]'), device);
    const editDialog = page.getByRole("dialog", { name: "Edit transaction" });
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByRole("textbox", { name: "Memo" })).toHaveValue("Pending card charge");
    await expectScreenshot(page, testInfo, "transactions-edit-dialog");
    return;
  }

  // A new row opens in edit mode without saving anything until it is left
  await press(page.getByRole("button", { name: "add row" }), device);
  await expect(page.getByRole("spinbutton", { name: "Day" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Amount" })).toBeFocused();
  await expectScreenshot(page, testInfo, "transactions-add-row");
});

// Nothing is imported: each file is opened and closed again
test("importing a CSV file", { tag: "@transactions" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  // Chequing's file: November is in the budget already, mostly
  const lines = [
    "12/19/2022,CORNER COFFEE #1234,4.75,,",
    "12/18/2022,ONLINE TRANSFER 88213,85.00,,",
    "12/18/2022,FRESHMART #12 DOWNTOWN,64.10,,",
    "12/17/2022,PAPER AND PENS 4410,23.40,,",
    "12/16/2022,CORNER COFFEE #1234,5.25,,",
    "12/15/2022,LAKESIDE BISTRO,42.18,,",
    "12/14/2022,PET PALACE 0092,31.99,,",
    "12/13/2022,MAPLE HARDWARE,18.60,,",
    "12/12/2022,CITY PARKING 5521,12.00,,",
    "12/12/2022,THE BOOK NOOK,27.15,,",
    "12/09/2022,PAYROLL DEPOSIT,,2100.00,",
  ];
  const openFile = (rows) =>
    page.getByLabel("CSV file to import").setInputFiles({
      name: "chequing.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(rows.join("\n")),
    });
  await openPage(page, pageDef("transactions"));
  await openFile(lines);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /^Chequing/ })).toBeVisible();
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "import-account");
  await press(dialog.getByRole("button", { name: "Fix the columns" }), device);
  await expect(dialog.getByText("Swap money in and out")).toBeVisible();
  await expectScreenshot(page, testInfo, "import-columns");
  await press(dialog.getByRole("button", { name: "Done" }), device);
  await press(dialog.getByRole("button", { name: /^Chequing/ }), device);
  await expect(dialog.getByRole("button", { name: /^Choose \d more envelopes$/ })).toBeDisabled();
  await page.mouse.move(0, 0);
  await expectScreenshot(page, testInfo, "import-check");
  await press(dialog.getByRole("button", { name: "PAPER AND PENS: more envelopes" }), device);
  await expect(page.getByRole("option", { name: /^Dining Out/ })).toBeVisible();
  await expectScreenshot(page, testInfo, "import-envelopes");
  // Tapping the empty search keeps the menu open, also once the keyboard takes
  // the bottom of the screen, and the search finds an envelope to tap
  const search = page.getByRole("combobox", { name: "Search envelopes" });
  await press(search, device);
  await expect(search).toBeFocused();
  if (device.touch) await page.setViewportSize({ width: device.width, height: Math.round(device.height * 0.55) });
  await press(search, device);
  await page.keyboard.type("din");
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(search).toBeInViewport({ ratio: 1 });
  const found = page.getByRole("option", { name: /^Dining Out/ });
  await expect(found).toBeInViewport({ ratio: 1 });
  await press(found, device);
  await expect(search).toBeHidden();
  await expect(dialog.getByRole("button", { name: "PAPER AND PENS: Dining Out" })).toBeVisible();
  await page.setViewportSize({ width: device.width, height: device.height });
  await press(dialog.getByRole("button", { name: "PAPER AND PENS: leave out" }), device);
  await press(dialog.getByRole("button", { name: "See every transaction" }), device);
  await dialog.getByRole("button", { name: "Hide the transactions" }).scrollIntoViewIfNeeded();
  await expectScreenshot(page, testInfo, "import-every-transaction");
});

// On a phone each picker's field takes a tap, and its list is still there and
// tappable once the keyboard has taken the bottom of the screen
for (const [name, tag, tab] of [
  ["transactions", "@transactions"],
  ["envelope-transfer", "@envelope-transfer"],
  ["net-worth", "@net-worth"],
  ["portfolio", "@portfolio", /^Activity/],
]) {
  test(`pickers with the keyboard open: ${name}`, { tag }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    test.skip(device.width >= LIST_VIEW_BELOW, "wider screens edit in the table");
    await openPage(page, pageDef(name));
    if (tab) await press(page.getByRole("tab", { name: tab }), device);
    await press(page.getByRole("button", { name: /^add/i }).first(), device);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const pickers = dialog.locator("input[role=combobox]");
    await expect(pickers.first()).toBeVisible();
    for (const picker of await pickers.all()) {
      await press(picker, device);
      await page.setViewportSize({ width: device.width, height: Math.round(device.height * 0.55) });
      await expect(picker).toBeFocused();
      const option = page.getByRole("option").first();
      await expect(option).toBeInViewport();
      await press(option, device);
      await expect(page.getByRole("listbox")).toBeHidden();
      await expect(picker).not.toHaveValue("");
      await page.setViewportSize({ width: device.width, height: device.height });
    }
  });
}

test("portfolio activity row in edit mode", { tag: "@portfolio" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  await openPage(page, pageDef("portfolio"));
  await press(page.getByRole("tab", { name: /^Activity/ }), device);

  if (device.width < LIST_VIEW_BELOW) {
    // Adding opens an empty dialog; tapping a card opens it with the row
    await press(page.getByRole("button", { name: "Add activity" }), device);
    const addDialog = page.getByRole("dialog", { name: "Add activity" });
    await expect(addDialog.getByRole("textbox", { name: "Shares" })).toBeVisible();
    await expectScreenshot(page, testInfo, "portfolio-add-dialog");
    await press(addDialog.getByRole("button", { name: "Cancel" }), device);
    await expect(addDialog).toBeHidden();

    await press(page.locator('[role="row"][data-id="3"]'), device);
    const editDialog = page.getByRole("dialog", { name: "Edit activity" });
    await expect(editDialog.getByRole("textbox", { name: "Memo", exact: true })).toHaveValue("Converted from CAD");
    await expectScreenshot(page, testInfo, "portfolio-edit-dialog");
    return;
  }

  // A new row opens in edit mode without saving anything until it is left
  await press(page.getByRole("button", { name: "Add activity" }), device);
  await expect(page.getByRole("combobox", { name: "Symbol" })).toBeVisible();
  await expectScreenshot(page, testInfo, "portfolio-add-row");
});

// The chart above the transactions grid, made from the Chart button: the
// panel, then the chart. List view has no charts, so not on the cover screen.
test("transactions chart", { tag: "@transactions" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  test.skip(device.width < LIST_VIEW_BELOW, "list view has no charts");
  await openPage(page, pageDef("transactions"));

  // A chart follows the grid's grouping
  const header = page.getByRole("columnheader", { name: "Envelope" });
  await header.hover();
  await press(header.getByRole("button", { name: /menu/i }), device);
  await press(page.getByRole("menuitem", { name: "Group by Envelope" }), device);
  await press(page.getByRole("button", { name: "Chart", exact: true }), device);
  await press(page.getByRole("button", { name: "Column", exact: true }), device);
  await press(page.getByRole("tab", { name: "Fields" }), device);
  // A field in the panel; MUI's markup names only its options button
  const field = (name) =>
    page
      .locator("div")
      .filter({ has: page.getByText(name, { exact: true }) })
      .filter({ has: page.getByRole("button", { name: "Field options" }) })
      .last();
  await press(field("Spent").getByRole("button", { name: "Field options" }), device);
  await press(page.getByRole("menuitem", { name: "Add to Series" }), device);
  await press(field("Envelope").getByRole("button", { name: "Field options" }), device);
  await press(page.getByRole("menuitem", { name: "Add to Categories" }), device);
  const chart = page.getByRole("region", { name: "Chart" });
  await expect(chart.getByText("Groceries", { exact: true })).toBeVisible();
  // The bars grow in (a script animation, which the screenshot can't turn off).
  // The viewport, scrolled to the panel: a full-page capture resizes the page
  // under the grid, which then logs MUI's "empty height" error now and then
  await page.getByRole("tab", { name: "Fields" }).scrollIntoViewIfNeeded();
  await expectScreenshot(page, testInfo, "transactions-charts-panel", { timeout: 15_000 });

  await press(page.getByRole("button", { name: "Close charts configuration" }), device);
  await expect(page.getByRole("tab", { name: "Fields" })).toBeHidden();
  await chart.scrollIntoViewIfNeeded();
  await expectScreenshot(page, testInfo, "transactions-chart");
});

test.describe("server unreachable", { tag: "@layout" }, () => {
  // Chromium logs each failed request as a console error
  test.use({ allowedProblems: /Failed to load resource/ });

  test("the screen with this device's copies", async ({ page }, testInfo) => {
    await page.route("**/api/**", (route) => route.abort());
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Can't reach the server" })).toBeVisible();
    await putDeviceCopies(page, {
      currentInstallID: "this-budget",
      installs: { "this-budget": ["budget-2022-12-20-0302.sql.gz", "budget-2022-12-12-0301.sql.gz"] },
    });
    await page.reload();
    await expect(page.getByRole("list", { name: "Copies of this budget" }).getByRole("listitem")).toHaveCount(2);
    await expectScreenshot(page, testInfo, "server-unreachable", { fullPage: true });
  });
});

test.describe("signed out", { tag: "@login" }, () => {
  // The page loaders get 401s until signing in
  test.use({ storageState: { cookies: [], origins: [] }, allowedProblems: /401/ });

  test("sign-in dialog", async ({ page }, testInfo) => {
    await page.goto("/");
    // No virtual authenticator: the screen's own passkey try can't sign in,
    // and it changes nothing on screen while it is pending
    await expect(page.getByRole("heading", { name: "Sign in to Open Envelopes" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeFocused();
    await expectScreenshot(page, testInfo, "sign-in");
  });
});
