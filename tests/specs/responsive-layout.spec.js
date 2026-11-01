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
const KNOWN_DEFECTS = [
  {
    audit: "AUDIT #3 (right sidebar overlays the page)",
    check: "overflow",
    pages: ["transactions"],
    devices: ["laptop"],
    reason:
      "the fixed 300px accounts and envelopes sidebar covers the grid's right side, and <main> scrolls sideways behind it",
  },
  {
    audit: "AUDIT #17 (net worth chart legend crowds the plot)",
    check: "charts",
    pages: ["net-worth"],
    devices: ["cover", "cover-tab", "phone-360", "phone-390"],
    reason: "the legend beside the chart and the y axis leave the plot under 60% of its width",
  },
  {
    audit: "AUDIT #20 (settings tabs run off the screen)",
    check: "navigation",
    pages: ["pages"],
    devices: ["phone-360", "phone-390"],
    reason: "the settings tabs don't scroll, so the Vendors tab is cut off",
  },
];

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

test("the browser emulates the device's screen and pointer", async ({ page }, testInfo) => {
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
  test(`${pageDef.name} doesn't scroll sideways`, async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    expectKnownDefect("overflow", pageDef.name, device);
    await openPage(page, pageDef);

    const layout = await settledLayout(page);
    const wideElements = `wide elements: ${layout.offenders.join("; ") || "none found"}`;
    expect(
      layout.documentWidth,
      `the page is wider than the ${layout.viewportWidth}px screen (${wideElements})`,
    ).toBeLessThanOrEqual(layout.viewportWidth);
    // <main> scrolls on its own (overflow: auto), so content wider than the
    // screen could hide in there without the document ever scrolling.
    // Allow a pixel for fractional widths.
    expect(
      layout.mainScrollWidth,
      `the page content scrolls sideways inside <main> (${wideElements})`,
    ).toBeLessThanOrEqual(layout.mainWidth + 1);
  });
}

for (const pageDef of PAGES.filter((candidate) => candidate.charts)) {
  test(`${pageDef.name} charts are drawn at a usable size`, async ({ page }, testInfo) => {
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

test.describe("navigation", () => {
  // The sidebar's pages, in an order that always changes page. The settings
  // page comes last because it has tabs of its own.
  const sidebarPages = [
    ["transactions", "Transactions"],
    ["envelope-transfer", "Envelope Transfer"],
    ["net-worth", "Net Worth"],
    ["account-reports", "Account Reports"],
    ["dashboard", "Dashboard"],
    ["settings-budget", "Settings"],
  ];
  const settingsTabs = [
    ["settings-accounts", "Accounts"],
    ["settings-vendors", "Vendors"],
    ["settings-budget", "Budget Config"],
  ];
  const pageNamed = (name) => PAGES.find((pageDef) => pageDef.name === name);

  test("every page is reachable from the sidebar and the settings tabs", async ({ page }, testInfo) => {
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

    for (const [pageName, tabName] of settingsTabs) {
      const tab = page.getByRole("tab", { name: tabName });
      // The tabs don't scroll, so a tab cut off by the edge of the tab bar
      // can't be reached
      const { tabRight, barRight } = await tab.evaluate((element) => ({
        tabRight: element.getBoundingClientRect().right,
        barRight: element.closest(".MuiTabs-scroller").getBoundingClientRect().right,
      }));
      expect(tabRight, `the "${tabName}" tab runs past the end of the tab bar`).toBeLessThanOrEqual(
        barRight + 1,
      );
      await press(tab, device);
      await expect.poll(() => new URL(page.url()).pathname).toBe(pageNamed(pageName).path);
      await pageNamed(pageName).ready(page);
    }
  });

  test("the envelope balances can be opened beside the transactions", async ({ page }, testInfo) => {
    const device = deviceOf(testInfo);
    expectKnownDefect("navigation", "envelopes", device);
    await openPage(page, pageNamed("transactions"));

    // Open by default on wide screens, a drawer behind the top bar's button
    // on narrow ones
    const heading = page.getByRole("heading", { name: "Envelopes" });
    const toggle = page.getByRole("button", { name: "toggle-right-sidebar" });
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
