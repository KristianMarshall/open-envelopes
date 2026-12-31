// Layout checks that don't need screenshots, run at every screen size in
// support/devices.cjs (one "layout-<device>" project each) on the seeded data.
// For every page: it doesn't scroll sideways, its charts are drawn at a usable
// size, and it can be reached from the navigation.
//
// Checks that fail today because of a real layout defect are listed in
// KNOWN_DEFECTS and marked test.fail(), like the bugs in KNOWN_ISSUES.md: the
// suite stays green and Playwright reports when a fix makes one pass. Remove
// its entry then.
//
// These are many short read-only checks, so the tests of a project share one
// page and move between pages by client-side navigation (see sharedPageTest) to
// keep the added run time down: a full load of the app takes about 2s.
const { sharedPageTest: test, expect } = require("../support/test");
const {
  PAGES,
  chartSvgs,
  openPage,
  press,
  openNavigation,
  settledLayout,
  settledBox,
} = require("../support/responsive");

// Layout defects found in the mobile audit. `check` is the test's kind,
// `pages` the pages (or navigation checks) it affects and `devices` the
// project device names (support/devices.cjs). `audit` names the audit item the
// fix belongs to.
// None left: items 17 and 20 are fixed, and item 3 is intended (below).
const KNOWN_DEFECTS = [];

// Not defects: the user decided these are intended.
// AUDIT #3: from 1050px the accounts and envelopes panel opens by default and
// overlays the right of the Transactions grid at laptop widths (1050 to about
// 1500px). The user's decision is that this is intended: it only opens by
// default when there's room, the content scrolls, and the panel can be closed.
const INTENDED_OVERFLOW = [{ page: "transactions", device: "laptop" }];

// Every check here is a @layout test; the ones about a page also carry its tag
// (error-404 only @layout)
const pageTag = (name) =>
  name.startsWith("settings-") ? "@settings" : name === "error-404" ? "@layout" : `@${name}`;
const tagsFor = (name) => ["@layout", pageTag(name)];

const deviceOf = (testInfo) => testInfo.project.metadata.device;

// Marks the running test as expected to fail when it is a known defect
function expectKnownDefect(check, pageName, device) {
  const defect = KNOWN_DEFECTS.find(
    (entry) =>
      entry.check === check &&
      entry.pages.includes(pageName) &&
      entry.devices.includes(device.name),
  );
  test.fail(Boolean(defect), defect && `${defect.audit}: ${defect.reason}`);
}

test("the browser emulates the device's screen and pointer", { tag: "@layout" }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  // Without a viewport meta tag a mobile browser lays pages out 980px wide
  await page.goto(
    'data:text/html,<meta name="viewport" content="width=device-width, initial-scale=1"><title>screen</title>',
  );
  const screen = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    coarse: matchMedia("(pointer: coarse)").matches,
    hover: matchMedia("(hover: hover)").matches,
  }));
  expect(screen).toEqual({
    width: device.width,
    height: device.height,
    coarse: device.touch,
    hover: !device.touch,
  });
});

for (const pageDef of PAGES) {
  test(`${pageDef.name} doesn't scroll sideways`, { tag: tagsFor(pageDef.name) }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    expectKnownDefect("overflow", pageDef.name, device);
    test.skip(
      INTENDED_OVERFLOW.some((entry) => entry.page === pageDef.name && entry.device === device.name),
      "the user decided the open envelope panel over the grid is intended (AUDIT #3)",
    );
    await openPage(page, pageDef);

    const layout = await settledLayout(page);
    const wideElements = `wide elements: ${layout.offenders.join("; ") || "none found"}`;
    expect(
      layout.documentWidth,
      `the page is wider than the ${layout.viewportWidth}px screen (${wideElements})`,
    ).toBeLessThanOrEqual(layout.viewportWidth);
    // <main> clips what is wider than it (overflow-x: clip), so content wider
    // than the screen could hide in there without the document ever scrolling.
    // Allow a pixel for fractional widths.
    expect(
      layout.mainScrollWidth,
      `the page content scrolls sideways inside <main> (${wideElements})`,
    ).toBeLessThanOrEqual(layout.mainWidth + 1);
  });
}

for (const pageDef of PAGES.filter((candidate) => candidate.charts)) {
  test(`${pageDef.name} charts are drawn at a usable size`, { tag: tagsFor(pageDef.name) }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    expectKnownDefect("charts", pageDef.name, device);
    await openPage(page, pageDef);
    await expect(chartSvgs(page)).toHaveCount(pageDef.charts);
    await settledLayout(page);

    for (const svg of await chartSvgs(page).all()) {
      const box = await svg.boundingBox();
      expect(box.width, "chart width").toBeGreaterThan(0);
      expect(box.height, "chart height").toBeGreaterThan(0);

      // The vertical legend sits beside the chart and, with the y axis, takes
      // its width from the plot (the area between the axes, as wide as the x
      // axis line). The plot should keep at least 60% of the chart's width.
      const { chartWidth, plotWidth } = await svg.evaluate((element) => {
        const wrapper = element.closest('[class*="MuiChartsWrapper"]') ?? element.parentElement;
        const xAxisLine = element.querySelector(
          '[class*="MuiChartsAxis-directionX"] [class*="MuiChartsAxis-line"]',
        );
        return {
          chartWidth: wrapper.getBoundingClientRect().width,
          plotWidth: xAxisLine?.getBoundingClientRect().width ?? 0,
        };
      });
      expect(plotWidth, "plot width").toBeGreaterThan(0);
      expect(
        plotWidth / chartWidth,
        `the plot is ${Math.round(plotWidth)}px of a ${Math.round(chartWidth)}px chart, the rest is axis and legend`,
      ).toBeGreaterThanOrEqual(0.6);
    }
  });
}

// Under the sm breakpoint (600px) the charts show six months and the legend is
// off until switched on, then sits below the plot
const SMALL_BELOW = 600;
const pageNamed = (name) => PAGES.find((pageDef) => pageDef.name === name);

test("net worth on a small screen charts six months with the legend off until asked", { tag: tagsFor("net-worth") }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  test.skip(device.width >= SMALL_BELOW, "wide screens chart twelve months with the legend on");
  await openPage(page, pageNamed("net-worth"));
  const chart = chartSvgs(page).first();

  // Today is Dec 20, 2022: July to December
  const months = ["Jul 2022", "Aug 2022", "Sep 2022", "Oct 2022", "Nov 2022", "Dec 2022"];
  // Labels thin out when they don't fit, as at 360px; the first one stays
  if (device.width >= 440) await expect(chart).toContainText(months.join(""));
  else await expect(chart).toContainText(months[0]);
  await expect(chart).not.toContainText("Jun 2022");
  const legendItems = page.getByRole("main").getByRole("list").getByRole("listitem");
  await expect(legendItems).toHaveCount(0);
  // The y axis uses short amounts, the figures keep cents
  await expect(chart).toContainText(/\$\d+(\.\d)?[kM]/);
  await expect(chart).not.toContainText("$100,000");

  // Switching the legend on puts it below the plot, in rows rather than a column
  const legendButton = page.getByRole("button", { name: "Legend", exact: true });
  await press(legendButton, device);
  await expect(legendButton).toHaveAttribute("aria-pressed", "true");
  await expect(legendItems.first()).toBeVisible();
  const plot = await chart.locator('[class*="MuiChartsAxis-directionX"] [class*="MuiChartsAxis-line"]').boundingBox();
  const first = await legendItems.first().boundingBox();
  const second = await legendItems.nth(1).boundingBox();
  expect(first.y, "legend is below the plot").toBeGreaterThan(plot.y);
  expect(second.y, "legend items share a row").toBeLessThan(first.y + first.height);
  const { chartWidth, plotWidth } = await chart.evaluate((element) => ({
    chartWidth: (element.closest('[class*="MuiChartsWrapper"]') ?? element.parentElement).getBoundingClientRect().width,
    plotWidth: element
      .querySelector('[class*="MuiChartsAxis-directionX"] [class*="MuiChartsAxis-line"]')
      .getBoundingClientRect().width,
  }));
  expect(plotWidth / chartWidth, "the legend doesn't take the plot's width").toBeGreaterThanOrEqual(0.6);

  await press(legendButton, device);
  await expect(legendItems).toHaveCount(0);
});

test("account reports toolbar lines up on a small screen", { tag: tagsFor("account-reports") }, async ({ page }, testInfo) => {
  const device = deviceOf(testInfo);
  test.skip(device.width >= SMALL_BELOW, "wide screens keep the filters in one right-aligned bar");
  await openPage(page, pageNamed("account-reports"));

  const main = page.getByRole("main");
  const categories = await main.getByRole("combobox", { name: "Exclude envelopes" }).boundingBox();
  const options = await main.getByRole("group", { name: "Chart options" }).boundingBox();
  const prevMonth = await main.getByRole("button", { name: "Previous month" }).boundingBox();
  await expect(main.getByRole("combobox", { name: "Filter Accounts" })).toHaveCount(0);
  expect(categories.width, "the select fills the row").toBeGreaterThan(device.width - 64);
  // The chart options start at the same edge; the month selector follows on the right or the next row
  expect(options.x, "chart options start at the filters' left edge").toBeLessThanOrEqual(categories.x + 16);
  expect(prevMonth.y + prevMonth.height).toBeGreaterThan(options.y);

  const chart = chartSvgs(page).first();
  await expect(chart).toContainText("Jul 2022");
  await expect(chart).not.toContainText("Jun 2022");
  await expect(main.getByRole("list").getByRole("listitem")).toHaveCount(0);
});

test.describe("navigation", { tag: "@layout" }, () => {
  // The sidebar's pages, in an order that always changes page. Settings
  // comes after them, since it has a list of sections of its own.
  const sidebarPages = [
    ["transactions", "Transactions"],
    ["envelope-transfer", "Envelope Transfer"],
    ["net-worth", "Net Worth"],
    ["portfolio", "Portfolio"],
    ["account-reports", "Account Reports"],
    ["dashboard", "Dashboard"],
  ];
  const settingsSections = [
    ["settings-accounts", "Accounts"],
    ["settings-vendors", "Vendors"],
    ["settings-net-worth", "Net Worth"],
    ["settings-users", "Users and passkeys"],
    ["settings-display", "Display and updates"],
    ["settings-budget", "Budget Config"],
  ];

  test("every page is reachable from the sidebar and the settings list", async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const device = deviceOf(testInfo);
    expectKnownDefect("navigation", "pages", device);
    await openPage(page, pageNamed("dashboard"));

    for (const [pageName, linkName] of sidebarPages) {
      const link = page.getByRole("link", { name: linkName, exact: true });
      // On a phone the sidebar is a drawer that opens from the menu button
      if (!(await link.isVisible())) await openNavigation(page, device);
      await press(link, device);
      await expect.poll(() => new URL(page.url()).pathname).toBe(pageNamed(pageName).path);
      await pageNamed(pageName).ready(page);
    }

    // Settings opens on Budget Config beside the list of sections on a wide
    // page, and on the list itself on a narrow one (the Fold)
    const settings = page.getByRole("link", { name: "Settings", exact: true });
    if (!(await settings.isVisible())) await openNavigation(page, device);
    await press(settings, device);
    // The app's own rule: the page's width (MainLayout's <main>) below 1536px
    const narrow = await page.locator("main").evaluate((main) => main.getBoundingClientRect().width < 1536);
    await expect.poll(() => new URL(page.url()).pathname).toBe(narrow ? "/settings" : "/settings/budget");
    if (!narrow) await pageNamed("settings-budget").ready(page);
    const list = page.getByRole("navigation", { name: "Settings" });

    for (const [pageName, title] of settingsSections) {
      // A row's name is its title, then its description on the narrow list
      const link = list.getByRole("link", { name: new RegExp(`^${title}`) });
      await press(link, device);
      await expect.poll(() => new URL(page.url()).pathname).toBe(pageNamed(pageName).path);
      await pageNamed(pageName).ready(page);
      if (narrow) {
        await press(page.getByRole("link", { name: "Back to Settings" }), device);
        await expect(page.getByRole("heading", { name: "Settings", level: 2 })).toBeVisible();
      } else await expect(link).toHaveAttribute("aria-current", "page");
    }
  });

  test("the envelope balances can be opened beside the transactions", async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    expectKnownDefect("navigation", "envelopes", device);
    await openPage(page, pageNamed("transactions"));

    // Open by default on wide screens, a drawer behind the top bar's button
    // on narrow ones
    const heading = page.getByRole("heading", { name: "Envelopes" });
    const toggle = page.getByRole("button", { name: "Envelope balances" });
    const wasOpen = await heading.isVisible();
    if (!wasOpen) await press(toggle, device);
    try {
      await expect(heading).toBeVisible();
      // The drawer slides in
      const box = await settledBox(heading);
      expect(box.x, "heading starts on screen").toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, "heading ends on screen").toBeLessThanOrEqual(device.width);
      await expect(page.getByRole("listitem").filter({ hasText: "Groceries" })).toBeVisible();
    } finally {
      // Leave the shared page as it was found. The drawer is a modal on narrow
      // screens, which hides the rest of the page, the button included, from
      // the accessibility tree, so close it with Escape.
      if (!wasOpen) {
        await page.keyboard.press("Escape");
        await expect(heading).toBeHidden();
      }
    }
  });
});

test.describe("top bar and toolbars", () => {
  test("the app title fits the top bar", { tag: "@layout" }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    await openPage(page, PAGES.find((pageDef) => pageDef.name === "dashboard"));
    // screenshot.css hides this title in screenshots, so check it here
    const title = page.locator("header .MuiTypography-h6");
    const { clientWidth, scrollWidth, text } = await title.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      text: element.textContent.trim(),
    }));
    expect(scrollWidth, "the title is cut off").toBeLessThanOrEqual(clientWidth);
    // Below the sm breakpoint (600px) the name is shortened to make room. The
    // development build adds " - Development" on wider screens only.
    if (device.width < 600) expect(text).toBe("OE");
    else expect(text).toMatch(/^Open Envelopes/);
    await expect(page.getByRole("banner").getByRole("img", { name: "logo" })).toBeVisible();
  });

  test("the version is in the sidebar above Send feedback, whole", { tag: "@layout" }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    await openPage(page, PAGES.find((pageDef) => pageDef.name === "dashboard"));
    const version = page.getByText(/^v\d+\.\d+\.\d+$/);
    const sidebar = page.locator(".MuiDrawer-paper", { has: page.getByRole("link", { name: "Settings", exact: true }) });

    // Docked, it shows whether the sidebar is open or closed; a phone's is a
    // drawer behind the menu button
    if (device.width < 600) {
      await expect(version).toHaveCount(0);
      await openNavigation(page, device);
    }
    const expectWhole = async () => {
      await expect(version).toBeVisible();
      const [text, paper] = [await settledBox(version), await settledBox(sidebar)];
      expect(text.x, "starts inside the sidebar").toBeGreaterThanOrEqual(paper.x);
      expect(text.x + text.width, "ends inside the sidebar").toBeLessThanOrEqual(paper.x + paper.width);
      const lastPage = await sidebar.getByRole("link", { name: "Account Reports" }).boundingBox();
      expect(text.y, "below the pages").toBeGreaterThanOrEqual(lastPage.y + lastPage.height);
      const feedback = await sidebar.getByRole("button", { name: "Send feedback" }).boundingBox();
      expect(text.y + text.height, "above Send feedback").toBeLessThanOrEqual(feedback.y);
    };
    await expectWhole();
    if (device.width < 600) {
      await page.keyboard.press("Escape");
      await expect(version).toHaveCount(0);
      return;
    }
    await openNavigation(page, device);
    await expectWhole();
    // Leave the shared page as it was found
    await openNavigation(page, device);
  });

  test("the top bar logo sits in the middle and the account menu's Settings opens Settings", { tag: "@layout" }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    await openPage(page, PAGES.find((pageDef) => pageDef.name === "dashboard"));
    const logo = page.getByRole("banner").getByRole("img", { name: "logo" });
    // .25rem beside it below sm (600px), .5rem above
    const side = device.width < 600 ? "4px" : "8px";
    await expect(logo).toHaveCSS("margin-left", side);
    await expect(logo).toHaveCSS("margin-right", side);
    const [bar, box] = [await page.getByRole("banner").boundingBox(), await logo.boundingBox()];
    expect(box.y + box.height / 2, "in the middle of the bar").toBeCloseTo(bar.y + bar.height / 2, 0);

    await press(page.getByRole("button", { name: "account of current user" }), device);
    await press(page.getByRole("menuitem", { name: "Settings" }), device);
    // Settings' list on a narrow page, Budget Config beside it on a wide one
    await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
    await expect(page).toHaveURL(/\/settings(\/budget)?$/);
    await expect(page.getByRole("menu")).toBeHidden();
  });

  // Privacy mode's switch: the top bar's eye button, or the account menu
  // below 400px, where the top bar has no room left for it (PRIVACY_IN_MENU)
  test("the privacy switch is in the top bar, or the account menu on the narrowest phones", { tag: "@layout" }, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    await openPage(page, PAGES.find((pageDef) => pageDef.name === "dashboard"));
    const topBarButton = page.getByRole("banner").getByRole("button", { name: "Hide amounts" });
    const openMenu = () => press(page.getByRole("button", { name: "account of current user" }), device);
    if (device.width >= 400) {
      await expect(topBarButton).toBeVisible();
      await openMenu();
      await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "Hide amounts" })).toHaveCount(0);
      return;
    }
    await expect(topBarButton).toHaveCount(0);
    await openMenu();
    await press(page.getByRole("menuitem", { name: "Hide amounts" }), device);
    await expect(page.getByRole("menu")).toBeHidden();
    await expect(page.getByText("$••••").first()).toBeVisible();
    await openMenu();
    await press(page.getByRole("menuitem", { name: "Show amounts" }), device);
    await expect(page.getByText("$••••")).toHaveCount(0);
  });

  // Grids with labelled toolbar buttons: below 600px they are icons (named by
  // aria-label, with a tooltip) so the toolbar fits
  for (const [pageName, buttons] of [
    ["transactions", ["add row"]],
    ["envelope-transfer", ["Add row", "Got Paid"]],
    ["settings-budget", ["Add Group", "Add Envelope"]],
    ["settings-accounts", ["Add Account"]],
    ["settings-vendors", ["Add Vendor"]],
  ]) {
    test(`${pageName} toolbar fits and keeps its buttons`, { tag: tagsFor(pageName) }, async ({ page }, testInfo) => {
      const device = deviceOf(testInfo);
      await openPage(page, PAGES.find((pageDef) => pageDef.name === pageName));
      const toolbar = page.getByRole("toolbar").first();
      await expect(toolbar).toBeVisible();
      for (const name of buttons)
        await expect(page.getByRole("button", { name, exact: true })).toBeVisible();

      // Nothing sticks out past the toolbar's right edge
      const { edge, widest } = await toolbar.evaluate((element) => ({
        edge: element.getBoundingClientRect().right,
        widest: Math.max(
          0,
          ...[...element.querySelectorAll("button")].map((child) => child.getBoundingClientRect().right),
        ),
      }));
      expect(widest, "a toolbar control runs past the toolbar").toBeLessThanOrEqual(edge + 1);

      // Icon-only below 600px: the label is a tooltip, not text
      const text = (await page.getByRole("button", { name: buttons[0], exact: true }).innerText()).trim();
      if (device.width < 600) expect(text, "icon-only button").toBe("");
      else expect(text.toLowerCase()).toBe(buttons[0].toLowerCase());
    });
  }

  // Settings' three tables share one width (settingsTableWidth.js), so they
  // line up from section to section; a narrower page shrinks them
  test("Settings' tables have the same width", { tag: "@settings" }, async ({ page }, testInfo) => {
    test.skip(deviceOf(testInfo).width < 1536, "the tables shrink with a narrower page");
    const widths = [];
    const hidden = [];
    for (const name of ["settings-budget", "settings-accounts", "settings-vendors"]) {
      await openPage(page, PAGES.find((pageDef) => pageDef.name === name));
      widths.push(Math.round((await page.getByRole("grid").boundingBox()).width));
      hidden.push(
        await page.locator(".MuiDataGrid-virtualScroller").evaluate((element) => element.scrollWidth - element.clientWidth),
      );
    }
    // 886px less the table's 1px border on each side
    expect(widths).toEqual([884, 884, 884]);
    expect(hidden, "columns past the table's edge, which it scrolls sideways to").toEqual([0, 0, 0]);
  });

  test("the Dashboard's Add button lines up with the month's buttons", { tag: "@dashboard" }, async ({ page }) => {
    await openPage(page, PAGES.find((pageDef) => pageDef.name === "dashboard"));
    const month = await page.getByRole("button", { name: "Choose month" }).boundingBox();
    const add = await page.getByRole("button", { name: "Add transaction" }).boundingBox();
    expect(Math.abs(add.y - month.y)).toBeLessThan(1);
    expect(Math.abs(add.y + add.height - (month.y + month.height))).toBeLessThan(1);
  });

  // With the pay above the table, To Allocate sticks under the top bar, so it
  // stays in view while the envelopes are filled in further down
  test("Budget Config's To Allocate stays in view as the page scrolls", { tag: tagsFor("settings-budget") }, async ({ page }) => {
    // Shorter than the screen, so the seed's few envelopes make the page scroll
    await page.setViewportSize({ width: page.viewportSize().width, height: 600 });
    await openPage(page, PAGES.find((pageDef) => pageDef.name === "settings-budget"));
    const toAllocate = page.getByRole("heading", { name: "To Allocate in Budget" }).filter({ visible: true });
    const grid = await page.getByRole("grid").boundingBox();
    test.skip((await toAllocate.boundingBox()).x >= grid.x + grid.width, "the pay panel is docked beside the table");
    await page.evaluate(() => {
      for (const element of [document.scrollingElement, document.querySelector("main")])
        element.scrollTop = element.scrollHeight;
    });
    const topBar = await page.getByRole("banner").boundingBox();
    await expect(async () => {
      const heading = await toAllocate.boundingBox();
      expect(heading.y).toBeGreaterThanOrEqual(topBar.y + topBar.height);
      expect(heading.y).toBeLessThan(topBar.y + topBar.height + 40);
    }).toPass();
  });

  // A Settings table is the window's height less the top bar, MainLayout's
  // padding and the section's title (--page-header), so the page doesn't
  // scroll down. The table's height doesn't depend on its rows (more scroll
  // inside it), so the seeded rows check the long case too. Phones show cards
  // as tall as their rows, and Budget Config with its pay panel above the
  // table (a narrower page) scrolls by design.
  for (const pageName of ["settings-budget", "settings-accounts", "settings-vendors"]) {
    test(`${pageName} fits the window without the page scrolling down`, { tag: tagsFor(pageName) }, async ({ page }, testInfo) => {
      test.skip(deviceOf(testInfo).width < 600, "cards on a phone");
      await openPage(page, PAGES.find((pageDef) => pageDef.name === pageName));
      const grid = await page.getByRole("grid").boundingBox();
      if (pageName === "settings-budget") {
        // The page holds a copy for each layout; the one shown
        const panel = await page.getByRole("heading", { name: "To Allocate in Budget" }).filter({ visible: true }).boundingBox();
        test.skip(panel.x < grid.x + grid.width, "the pay panel sits above the table");
      }
      const overflow = await page.evaluate(() => {
        const main = document.querySelector("main");
        return Math.max(
          document.documentElement.scrollHeight - window.innerHeight,
          main.scrollHeight - main.clientHeight,
        );
      });
      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
});
