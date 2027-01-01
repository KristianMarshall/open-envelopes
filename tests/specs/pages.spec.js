// Read-only checks for every page against the seed data in fixtures/seed.sql.
// Each page test asserts hand-checked key values, then compares:
// - an ARIA snapshot of the main content (every grid value, label and control)
// - a full-page screenshot (layout and styling)
// Refresh both after an intentional UI change with `yarn test:update`.
const { test, expect } = require("../support/test");
const { fakeGettingStartedUser } = require("../support/gettingStartedUser");
const { putDeviceCopies } = require("../support/deviceCopies");
const { TEST_USER_EMAIL } = require("../support/config.cjs");
const { version } = require("../../eb-frontend/package.json");
const { RELOADED, enterSampleBudget } = require("../support/sampleBudget");

// Rows of grids with selection checkboxes start with the checkbox's label
// Budget Config numbers its rows (A1 notation), so a name may follow a number
const row = (page, name) => page.getByRole("row", { name: new RegExp(`^(Select row )?(\\d+ )?${name}\\b`) });
// The header row is in its own rowgroup, so match the first row with cells
const firstDataRow = (page) =>
  page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
// The chart SVG is aria-hidden; MUI X exposes it through a status region instead
const chart = (page) =>
  page.getByRole("main").getByRole("img", { includeHidden: true }).filter({ hasText: "Month" });

async function expectSnapshots(page, name) {
  // The screenshot comes first: it waits for two identical captures, so the
  // grid has finished laying out (e.g. its actions column) before the ARIA tree
  // is read
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  // Compared as exact text: toMatchAriaSnapshot generates regexes for numbers,
  // which would let a wrong balance through
  await expect(async () => {
    expect(await page.getByRole("main").ariaSnapshot()).toMatchSnapshot(`${name}-aria.yml`);
  }).toPass({ timeout: 5_000 });
}

async function expectChartsRendered(page, count) {
  await expect(chart(page)).toHaveCount(count);
  for (const svg of await chart(page).all()) {
    const box = await svg.boundingBox();
    expect(box.width, "chart width").toBeGreaterThan(300);
    expect(box.height, "chart height").toBeGreaterThan(200);
  }
}

test.describe("dashboard", { tag: "@dashboard" }, () => {
  test("shows December's envelopes and balances", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    await expect(row(page, "Available to Budget")).toContainText("$20,400.00");
    await expect(row(page, "Rent")).toContainText("-$600.00");
    await expect(row(page, "Groceries")).toContainText("$461.41");
    for (const group of ["Housing", "Everyday", "Savings Goals"])
      await expect(row(page, group)).toBeVisible();
    await expect(row(page, "Old Hobby"), "hidden envelope").toHaveCount(0);

    // Right sidebar: account balances exclude the pending $42.18 charge
    const sidebar = page.getByRole("listitem");
    await expect(sidebar.filter({ hasText: "Chequing" })).toContainText("$10,990.64");
    await expect(sidebar.filter({ hasText: "Savings" }).first()).toContainText("$10,500.00");
    await expect(sidebar.filter({ hasText: "Cash" })).toContainText("$51.32");
    await expect(sidebar.filter({ hasText: "Old Credit Card" }), "hidden account").toHaveCount(0);

    await expectSnapshots(page, "dashboard");
  });

  test("month selector moves between months", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    await page.getByRole("button", { name: "Previous month" }).click();
    await expect(page.getByRole("heading", { name: "November 2022" })).toBeVisible();
    await expect(page).toHaveURL(/endDate=2022-11/);
    await expect(row(page, "Available to Budget")).toContainText("$19,350.00");
    await expect(row(page, "Rent")).toContainText("$0.00");
    await expect(row(page, "Groceries")).toContainText("$536.41");

    await page.getByRole("button", { name: "Next month" }).click();
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    await expect(row(page, "Rent")).toContainText("-$600.00");
  });
});

test("transactions lists every transaction, newest first", { tag: "@transactions" }, async ({ page }) => {
  await page.goto("/transactions");
  await expect(page.getByText(/of 34$/)).toBeVisible();

  const firstRow = firstDataRow(page);
  await expect(firstRow).toContainText("Dec 19, 2022");
  await expect(firstRow).toContainText("-$42.18");
  await expect(firstRow).toContainText("Lakeside Bistro");
  await expect(firstRow).toContainText("Pending card charge");

  await expectSnapshots(page, "transactions");
});

test("envelope transfer lists transfers and the pending auto transfer", { tag: "@envelope-transfer" }, async ({ page }) => {
  await page.goto("/envelope-transfer");
  await expect(page.getByText(/of 25$/)).toBeVisible();
  await expect(row(page, "Thu, Dec 01, 2022")).toHaveCount(6);

  // Second paycheque of the month: the other half of each December budget.
  // The tooltip text describes the button; its name stays "Got Paid".
  await expect(page.getByRole("button", { name: "Got Paid" })).toHaveAccessibleDescription(
    "Requires $1,050.00 in Available to Budget",
  );

  await expectSnapshots(page, "envelope-transfer");
});

// A figure from the row above the net worth chart
const figure = (page, name) => page.getByRole("group", { name, exact: true });
// The chart legend is the only list on the page
const legendItems = (page) => page.getByRole("main").getByRole("list").getByRole("listitem");

test("portfolio shows the totals, holdings and activity", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/portfolio");
  await expect(row(page, "XEQT.TO").first()).toBeVisible();

  // The seeded TFSA and RRSP on Dec 20 (see fixtures/seed.sql). Prices are
  // the seeded closes: XEQT.TO 24.2252, AAPL 133.3278 (USD) at 1.371071.
  // - TFSA: 150 XEQT.TO $3,633.78, 6 AAPL $1,096.81 and cash $361.75, plus
  //   $783.00 pending (the AAPL sale is booked in CAD on Dec 21): $5,875.34
  // - RRSP: 100 XEQT.TO $2,422.52 and cash $645.05: $3,067.57
  // - Today is the change since Dec 19 without deposits (each position
  //   rounded to the cent); the gain includes the AAPL sale's realized loss
  //   of $35.00, which the holdings' total row (unrealized gains) doesn't
  await expect(figure(page, "Total value")).toContainText("$8,942.91");
  await expect(figure(page, "Today")).toContainText("-$16.82");
  await expect(figure(page, "Total gain")).toContainText("-$78.84");
  await expect(figure(page, "Realized this year")).toContainText("-$35.00");
  await expect(figure(page, "Dividends this year")).toContainText("$21.75");

  await expect(row(page, "XEQT.TO iShares Core Equity ETF Portfolio TFSA")).toContainText("$3,633.78");
  await expect(row(page, "XEQT.TO iShares Core Equity ETF Portfolio RRSP")).toContainText("$2,422.52");
  await expect(row(page, "AAPL")).toContainText("$1,096.81");
  await expect(row(page, "AAPL")).toContainText("US$133.3278");
  // Cash is its own row per account, with the cash booked later beside it
  await expect(row(page, "Cash \\$783.00 pending TFSA")).toContainText("$1,144.75");
  await expect(row(page, "Cash RRSP")).toContainText("$645.05");
  await expect(row(page, "Total")).toContainText("$8,942.91");
  await expect(page.getByRole("tab", { name: "Holdings (3)" })).toBeVisible();

  await expectSnapshots(page, "portfolio");

  // The activity log, newest first, with the AAPL sale's pending booking
  await page.getByRole("tab", { name: "Activity (7)" }).click();
  await expect(firstDataRow(page)).toContainText("Dec 15, 2022");
  await expect(firstDataRow(page)).toContainText("Dividend");
  await expect(firstDataRow(page)).toContainText("$21.75");
  // The AAPL trades' amounts were typed to match the broker, which worked
  // out their rate: the sale's 1.35 is 0.8% below the day's close of
  // 1.3607. The XEQT.TO buys have no rate.
  const sale = row(page, "Mon, Dec 12, 2022");
  await expect(sale).toContainText("+$783.00");
  await expect(sale.locator('[data-field="activityConversionRate"]')).toHaveText("1.3500-0.8%");
  await sale.locator('[data-field="activityConversionRate"]').getByText("-0.8%").hover();
  await expect(page.getByRole("tooltip")).toHaveText("Rate used 1.3500; the day's close 1.3607");
  await expect(row(page, "Tue, Oct 04, 2022")).toContainText("-$2,354.95");
  await expect(row(page, "Tue, Oct 04, 2022").locator('[data-field="activityConversionRate"]')).toHaveText("");
  // The optional fields' columns show when some row has a value. Only the
  // columns in view are drawn, so scroll to the last one
  await page.locator(".MuiDataGrid-virtualScroller").evaluate((element) => (element.scrollLeft = element.scrollWidth));
  await expect(page.getByRole("columnheader", { name: "Settlement date" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Conversion memo" })).toHaveCount(0);
});

test("the version gets an orange dot when a newer one is out, and says how to update", { tag: "@layout" }, async ({ page }) => {
  // The e2e backend answers an older version (no dot): answer a newer one
  await page.route("**/api/updates", (route) => route.fulfill({ json: { enabled: true, latest: "99.0.0" } }));
  await page.goto("/");
  const version = page.getByRole("button", { name: /update available/ });
  await expect(version).toBeVisible();
  await version.hover();
  await expect(page.getByRole("tooltip", { name: "Update available: v99.0.0" })).toBeVisible();
  await version.click();
  await expect(page.getByRole("heading", { name: "Version 99.0.0 is available" })).toBeVisible();
  await expect(page.getByRole("link", { name: "How to update" })).toHaveAttribute("href", /#updating$/);
});

test("on a phone the menu button has the dot of a newer version, and the menu the version", { tag: "@layout" }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route("**/api/updates", (route) => route.fulfill({ json: { enabled: true, latest: "99.0.0" } }));
  await page.goto("/");
  const menu = page.getByRole("button", { name: "toggle sidebar" });
  await expect(menu.locator(".MuiBadge-dot")).toBeVisible();
  await menu.click();
  await page.getByRole("button", { name: /update available/ }).click();
  await expect(page.getByRole("heading", { name: "Version 99.0.0 is available" })).toBeVisible();
});

test("with automatic updates on, the notice says the new version installs tonight", { tag: "@layout" }, async ({ page }) => {
  // A time zone is set, so the page reports none (this project only reads)
  const updates = {
    enabled: true,
    latest: "99.0.0",
    timeZone: "UTC",
    autoUpdate: { enabled: true, running: "1.0.0", last: null },
    backup: null,
  };
  await page.route("**/api/updates", (route) => route.fulfill({ json: updates }));
  await page.goto("/");
  await page.getByRole("button", { name: /update available/ }).click();
  await expect(page.getByText("It installs automatically tonight, between 2 and 5 a.m.", { exact: false })).toBeVisible();
  await expect(page.getByText(/run the setup command again/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "How to update" })).toBeVisible();
});

test("on a hosted budget the notice says the update is installed for them, not how to install it", { tag: "@layout" }, async ({ page }) => {
  await page.route("**/api/updates", (route) => route.fulfill({ json: { enabled: true, latest: "99.0.0", hosted: true } }));
  await page.goto("/");
  await page.getByRole("button", { name: /update available/ }).click();
  await expect(page.getByRole("heading", { name: "Version 99.0.0 is available" })).toBeVisible();
  await expect(page.getByText(/there's nothing for you to do: the update is installed for you\.$/)).toBeVisible();
  await expect(page.getByText(/run the setup command again/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "How to update" })).toHaveCount(0);
  // To look at: the notice
  await page.locator(".MuiPopover-paper").screenshot({ path: test.info().outputPath("hosted-update-notice.png") });
});

test("the sidebar shows Portfolio only once there is an investment account", { tag: ["@portfolio", "@layout"] }, async ({ page }) => {
  const portfolioLink = page.getByRole("link", { name: "Portfolio" });
  await page.goto("/");
  await expect(portfolioLink).toHaveCount(1);
  // The seed has two investment accounts: answer the list with none instead
  await page.route("**/api/portfolio/accounts", (route) => route.fulfill({ json: [] }));
  await page.reload();
  await expect(page.getByRole("link", { name: "Transactions" }).first()).toBeVisible();
  await expect(portfolioLink).toHaveCount(0);
});

test("portfolio value chart: lines or stacked, and dragging shows the change", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/portfolio");
  const lines = page.getByRole("button", { name: "Lines" });
  await lines.click();
  await expect(lines).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Stacked" })).toHaveAttribute("aria-pressed", "false");

  // The change shows while dragging and goes on release
  const chart = page.locator(".MuiChartsSurface-root").first();
  const box = await chart.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, y, { steps: 5 });
  const change = chart.getByText(/^[+-]?\$[\d,.]+ \([+-]?[\d.]+%\)$/);
  await expect(change).toBeVisible();
  await page.mouse.up();
  await expect(change).toHaveCount(0);
});

test("the value chart's range says what was gained, without the money put in", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/portfolio");
  const gain = page.getByRole("group", { name: "Gain over the range" });
  // Everything since the first of the $6,000 and $3,000 deposits: the total
  // gain (-$78.84) and the dividend
  await expect(gain).toHaveText("-$57.09 since you started, with $21.75 in dividends and without the $9,000.00 you put in");
  await page.getByRole("button", { name: "1M", exact: true }).click();
  await expect(gain).toHaveText(/^[+-]\$[\d.,]+ in the past month, with \$21\.75 in dividends$/);
});

test("the charts go back to the same range earlier, and to a day in the calendar", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/portfolio");
  const period = page.getByRole("group", { name: "Period" });
  const earlier = period.getByRole("button", { name: "Earlier" });
  const later = period.getByRole("button", { name: "Later" });
  const dates = period.getByRole("button", { name: /choose the last day/ });
  const gain = page.getByRole("group", { name: "Gain over the range" });
  // The past year reaches the first deposit, so there is nothing before it
  await expect(earlier).toBeDisabled();
  await page.getByRole("button", { name: "1W", exact: true }).click();
  await expect(dates).toHaveText("Dec 13 – Dec 20");
  await expect(later).toBeDisabled();
  await earlier.click();
  await earlier.click();
  await expect(dates).toHaveText("Nov 29 – Dec 6");
  await expect(gain).toHaveText(/^[+-]\$[\d.,]+ from Nov 29 to Dec 6$/);
  // Another range keeps the day it ends on; everything has no other period
  await page.getByRole("button", { name: "1M", exact: true }).click();
  await expect(dates).toHaveText("Nov 6 – Dec 6");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(period).toHaveCount(0);

  // A holding opens on the same day, a Tuesday; the day before is Monday's,
  // and the one before a Sunday's is Friday's
  await page.getByRole("link", { name: "AAPL" }).first().click();
  const change = page.getByRole("group", { name: "Change over the range" });
  await expect(change).toHaveText("US$160.00 US$0.00 (0.00%) on Dec 6");
  await earlier.click();
  await expect(change).toHaveText(/on Dec 5$/);
  await earlier.click();
  await expect(change).toHaveText(/on Dec 2$/);
  await later.click();
  await expect(change).toHaveText(/on Dec 5$/);
  await dates.click();
  await page.getByRole("gridcell", { name: "11", exact: true }).click();
  await expect(change).toHaveText(/on Dec 9$/);
  await dates.click();
  await page.getByRole("button", { name: "Today", exact: true }).click();
  await expect(change).toHaveText(/today$/);
});

test("a holding's view: its figures over both accounts, its chart and its activities", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/portfolio");
  await row(page, "XEQT.TO iShares Core Equity ETF Portfolio RRSP").getByRole("link", { name: "XEQT.TO" }).click();
  await expect(page).toHaveURL(/\/portfolio\?holding=1$/);
  await expect(page.getByRole("heading", { name: "XEQT.TO" })).toBeVisible();

  // The TFSA's 150 and the RRSP's 100 (see the test above): cost 3615 and
  // 2354.95, the TFSA's dividend of $21.75
  await expect(figure(page, "Value")).toContainText("$6,056.30");
  await expect(figure(page, "Shares")).toContainText("250");
  await expect(figure(page, "Average cost")).toContainText("$23.8798");
  await expect(figure(page, "Gain")).toContainText("+$86.35");
  await expect(figure(page, "Realized gain")).toContainText("$0.00");
  await expect(figure(page, "Dividends")).toContainText("$21.75");
  await expect(figure(page, "Total return")).toContainText("+$108.10");
  await expect(figure(page, "Held since")).toContainText(/Sep\.? 7, 2022/);
  await expect(page.locator(".MuiChartsSurface-root")).toBeVisible();

  // Its chart: today's price, then a longer range, then the holding's value
  const change = page.getByRole("group", { name: "Change over the range" });
  await expect(change).toHaveText("$160.00 $0.00 (0.00%) today");
  const ranges = page.getByRole("group", { name: "Time range" }).getByRole("button");
  await expect(ranges).toHaveText(["1D", "1W", "1M", "3M", "6M", "YTD", "1Y", "5Y"]);
  await page.getByRole("button", { name: "1M", exact: true }).click();
  await expect(change).toHaveText("$160.00 $0.00 (0.00%) in the past month");
  await page.getByRole("button", { name: "Value", exact: true }).click();
  await expect(change).toHaveCount(0);
  await expect(ranges).toHaveText(["1W", "1M", "3M", "6M", "YTD", "1Y", "All"]);
  await expect(page.locator(".MuiChartsSurface-root")).toBeVisible();

  // Its activities only: the two buys and the dividend
  await expect(page.getByRole("row", { name: /XEQT\.TO/ })).toHaveCount(3);
  await expect(page.getByRole("row", { name: /AAPL/ })).toHaveCount(0);

  // One account: the RRSP's alone
  await page.getByRole("combobox", { name: "Account" }).click();
  await page.getByRole("option", { name: "RRSP" }).click();
  await expect(page).toHaveURL(/account=2/);
  await expect(figure(page, "Value")).toContainText("$2,422.52");
  await expect(page.getByRole("row", { name: /XEQT\.TO/ })).toHaveCount(1);

  await page.getByRole("link", { name: "All holdings" }).click();
  await expect(page).toHaveURL(/\/portfolio\?account=2$/);
  await expect(figure(page, "Total value")).toContainText("$3,067.57");
});

test("the value chart by holding, whose legend opens a holding", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/portfolio");
  // The allocation's list opens a holding too
  await page.getByRole("link", { name: "AAPL" }).first().click();
  await expect(page.getByRole("heading", { name: "AAPL" })).toBeVisible();
  await expect(figure(page, "Realized gain")).toContainText("-$35.00");
  await page.goBack();

  await page.getByRole("button", { name: "By holding" }).click();
  await expect(page.getByRole("button", { name: "By holding" })).toHaveAttribute("aria-pressed", "true");
  for (const name of ["XEQT.TO", "AAPL", "Cash"])
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "XEQT.TO", exact: true }).click();
  await expect(page).toHaveURL(/holding=1/);
  await page.goBack();
  await page.getByRole("button", { name: "By account" }).click();
});

test("portfolio shows one account from the Accounts panel's link", { tag: "@portfolio" }, async ({ page }) => {
  await page.goto("/");
  const investments = page.getByRole("listitem").filter({ hasText: "Investments" });
  await expect(investments).toContainText("$8,942.91");
  await page.getByRole("link", { name: /^RRSP/ }).click();
  await expect(page).toHaveURL(/\/portfolio\?account=2/);
  await expect(figure(page, "Total value")).toContainText("$3,067.57");
  await expect(row(page, "XEQT.TO")).toHaveCount(1);
  await expect(page.getByRole("tab", { name: "Holdings (1)" })).toBeVisible();
});

test("net worth charts accounts, assets and liabilities, and lists the entries", { tag: "@net-worth" }, async ({ page }) => {
  await page.goto("/networth");
  await expect(page.getByText(/1–13 of 13$/)).toBeVisible();
  await expectChartsRendered(page, 1);

  // December's figures. Today is Dec 20, so entries up to Dec 15 count.
  // - Budget accounts count their balance on Dec 31, without the pending
  //   charge: Chequing $10,990.64, Savings $10,500.00 and Old Credit Card
  //   -$195.00 (hidden, still counted). Cash ($51.32) is switched off.
  // - Assets: Home $455,000.00, Investments $43,420.80, Savings Bonds
  //   $2,500.00 (last updated in 2021, so it carries forward) and Old Car $0
  //   (sold in October). Defunct Fund is deleted and not counted.
  // - Owed: Mortgage $316,700.00 and Student Loan $10,500.00 (last updated in
  //   August, so it carries forward).
  // Assets are $522,411.44 (10,990.64 + 10,500 + 455,000 + 43,420.80 + 2,500),
  // liabilities $327,395.00 (195 + 316,700 + 10,500), and net worth the
  // difference.
  await expect(figure(page, "Net worth")).toContainText("$195,016.44");
  await expect(figure(page, "Assets")).toContainText("$522,411.44");
  await expect(figure(page, "Liabilities")).toContainText("-$327,395.00");

  // Accounts, then items by name
  await expect(legendItems(page)).toHaveText([
    "Chequing",
    "Savings",
    "Old Credit Card",
    "Home",
    "Investments",
    "Mortgage",
    "Old Car",
    "Savings Bonds",
    "Student Loan",
    "Net",
  ]);
  await expect(legendItems(page).filter({ hasText: /^Cash$/ }), "account switched off").toHaveCount(0);
  await expect(page.getByText("Defunct Fund"), "deleted item").toHaveCount(0);

  const firstRow = firstDataRow(page);
  await expect(firstRow).toContainText("$455,000.00");
  await expect(firstRow).toContainText("Appraisal");
  // A liability shows as negative, in red, like debts on the other pages
  const mortgage = row(page, "Thu, Dec 15, 2022 -\\$316,700\\.00 Mortgage");
  await expect(mortgage).toBeVisible();
  await expect(mortgage.getByRole("gridcell", { name: "-$316,700.00" })).toHaveClass(/negative/);
  await expect(firstRow.getByRole("gridcell", { name: "$455,000.00" })).toHaveClass(/positive/);
  await expect(row(page, "Mon, Oct 31, 2022 \\$0\\.00 Old Car Sold"), "hidden item is still listed").toBeVisible();

  await expectSnapshots(page, "net-worth");
});

test("net worth Legend toggle hides the legend and only responds to its own clicks", { tag: "@net-worth" }, async ({ page }) => {
  await page.goto("/networth");
  await expectChartsRendered(page, 1);
  const options = page.getByRole("group", { name: "Chart options" });
  const legend = options.getByRole("button", { name: "Legend" });
  const stack = options.getByRole("button", { name: "Stack" });
  await expect(legend).toHaveAttribute("aria-pressed", "true");
  await expect(stack).toHaveAttribute("aria-pressed", "true");

  // Clicking the empty space beside the toggles leaves them alone
  const box = await options.boundingBox();
  await page.mouse.click(box.x - 150, box.y + box.height / 2);
  await expect(legend).toHaveAttribute("aria-pressed", "true");
  await expect(stack).toHaveAttribute("aria-pressed", "true");
  await expect(legendItems(page).first()).toBeVisible();

  await legend.click();
  await expect(legend).toHaveAttribute("aria-pressed", "false");
  await expect(legendItems(page)).toHaveCount(0);
});

test("net worth month selector moves the chart back in time", { tag: "@net-worth" }, async ({ page }) => {
  await page.goto("/networth");
  await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
  await expectChartsRendered(page, 1);
  await expect(chart(page)).toContainText("Jan 2022");
  await expect(chart(page)).toContainText("Dec 2022");

  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page.getByRole("heading", { name: "November 2022" })).toBeVisible();
  await expect(page).toHaveURL(/endDate=2022-11/);
  await expect(chart(page)).toContainText("Dec 2021");
  await expect(chart(page)).toContainText("Nov 2022");
  await expect(chart(page)).not.toContainText("Dec 2022");
  // November: Chequing $10,470.64, Savings $10,500.00, Old Credit Card
  // -$195.00, Home $450,000.00 (September's entry carries forward),
  // Investments $40,875.25, Savings Bonds $2,500.00, Mortgage -$317,800.00 and
  // Student Loan -$10,500.00. Assets $514,345.89, liabilities $328,495.00.
  await expect(figure(page, "Net worth")).toContainText("$185,850.89");
  await expect(figure(page, "Assets")).toContainText("$514,345.89");
  await expect(figure(page, "Liabilities")).toContainText("-$328,495.00");

  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
  await expect(chart(page)).toContainText("Dec 2022");
});

test.describe("calendar", { tag: "@calendar" }, () => {
  const upcoming = (page) => page.getByRole("region", { name: "Next 30 days" });
  const bill = (page, name) => upcoming(page).getByRole("listitem").filter({ hasText: name });

  test("shows what is paid and what is expected, with what is missing", async ({ page }) => {
    // The seed has suggestions off
    await page.route("**/api/suggestion", (route) => route.fulfill({ json: { daysAhead: 14, refusals: [] } }));
    await page.goto("/bills");
    // The seed has no payday entered
    await expect(figure(page, "Due in the next 2 weeks")).toContainText("$1,200.00");
    await expect(figure(page, "Due in the next 2 weeks")).toContainText("1 bill");
    await expect(figure(page, "Still due in December")).toContainText("$1,280 paid so far");
    const month = page.getByRole("grid");
    await expect(month.getByText("✓ December rent $1,200")).toBeVisible();
    await expect(month.getByText("✓ Northwind Internet $80")).toBeVisible();
    await expect(bill(page, "January rent")).toContainText("Jan");
    await expect(bill(page, "January rent").getByRole("button", { name: "Add January rent" })).toBeVisible();
    await expect(bill(page, "Northwind Internet")).toContainText("$80.00");
    await expectSnapshots(page, "calendar");

    await page.getByRole("button", { name: /next month/i }).click();
    await expect(month.getByText("✨ February rent $1,200")).toBeVisible();
  });

  test("says so when suggestions are off", async ({ page }) => {
    await page.goto("/bills");
    await expect(page.getByText("Suggested transactions are off")).toBeVisible();
    await expect(upcoming(page)).toContainText("Nothing yet");
    await expect(page.getByRole("grid").getByText("✓ December rent $1,200")).toBeVisible();
  });
});

test("spending goes from the groups to an envelope's transactions", { tag: "@spending" }, async ({ page }) => {
  await page.goto("/reports/spending");
  await expect(figure(page, "Came in")).toContainText("$2,100.00");
  await expect(figure(page, "Spent")).toContainText("$1,622.18");
  await expect(figure(page, "Kept")).toContainText("$477.82");
  // Housing and Everyday; nothing was spent from Savings Goals
  await expect(page.locator(".MuiPieChart-arc")).toHaveCount(2);
  await expect(page.getByRole("main").getByText("Dec", { exact: true })).toBeVisible();
  // The months are split by the same groups
  const legend = page.locator(".MuiChartsLegend-root");
  await expect(legend).toContainText("Housing");
  await expect(legend).toContainText("Everyday");
  const line = (name) => page.getByRole("main").getByRole("link", { name: new RegExp(`^${name}`) });
  await expect(line("Housing")).toContainText("$1,280.00");
  await expect(line("Housing")).toContainText("79%");
  await expectSnapshots(page, "spending");

  // Another range, then down to the envelope and back up
  const threeMonths = page.getByRole("button", { name: "3 months" });
  await threeMonths.click();
  await expect(threeMonths).toHaveAttribute("aria-pressed", "true");
  await line("Everyday").click();
  await expect(figure(page, "Spent")).toContainText("$975.27");
  await expect(line("Groceries")).toContainText("$832.94");
  await line("Groceries").click();
  const transactions = page.getByRole("list", { name: "Transactions" }).getByRole("listitem");
  await expect(transactions).toHaveCount(6);
  await expect(transactions.first()).toContainText("Holiday baking");
  await expect(page.getByText("Budget $450 a month")).toBeVisible();
  await page.goBack();
  await expect(line("Groceries")).toBeVisible();
  await page.goBack();
  await expect(line("Housing")).toContainText("$3,840.00");
});

test("account reports chart a year of activity and balances", { tag: "@account-reports" }, async ({ page }) => {
  await page.goto("/reports/account");
  await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
  await expectChartsRendered(page, 2);
  await expect(chart(page).first()).toContainText("Jan 2022");
  await expect(chart(page).first()).toContainText("Dec 2022");
  for (const series of ["Chequing Income", "Chequing Expenses", "Net"])
    await expect(page.getByRole("main").getByText(series, { exact: true })).toBeVisible();

  await expectSnapshots(page, "account-reports");
});

test.describe("settings", { tag: "@settings" }, () => {
  test("budget config lists envelopes by group with paycheque summary", async ({ page }) => {
    await page.goto("/settings/budget");
    await expect(row(page, "Rent")).toContainText("$1,200.00");
    await expect(row(page, "Old Hobby"), "hidden envelopes are still listed").toBeVisible();
    await expect(page.getByRole("combobox", { name: "Frequency" })).toHaveText("Bi-Weekly");
    await expect(page.getByLabel("Avg Paycheque")).toHaveValue("2100");
    // $2,100 × 26 / 12 = $4,550 a month, less $2,100 of monthly budgets
    await expect(page.getByText("$4,550.00", { exact: true })).toBeVisible();
    await expect(page.getByText("$2,450.00")).toBeVisible();

    await expectSnapshots(page, "settings-budget");
  });

  test("a new envelope's or group's name is selected, so typing replaces it", async ({ page }) => {
    await page.goto("/settings/budget");
    const name = page.locator('.MuiDataGrid-row--editing [data-field="categoryName"] input');
    for (const [button, placeholder] of [["Add Envelope", "New Envelope"], ["Add Group", "New Group"]]) {
      await page.getByRole("button", { name: button }).click();
      await expect(name).toBeFocused();
      await expect(name).toHaveValue(placeholder);
      await page.keyboard.type("Gifts");
      await expect(name).toHaveValue("Gifts");
      // The text editor debounces input (~200ms): pause as a user would, or
      // its late update looks for the row Escape already took out
      await page.waitForTimeout(500);
      // Never saved: Escape takes the row out
      await page.keyboard.press("Escape");
      await expect(name).toHaveCount(0);
    }
    // An envelope being edited keeps its name, the caret at its end
    await row(page, "Rent").getByRole("gridcell", { name: "Rent" }).click();
    await page.keyboard.press("Enter");
    await expect(name).toBeFocused();
    await page.keyboard.type("s");
    await expect(name).toHaveValue("Rents");
    await page.waitForTimeout(500);
    await page.keyboard.press("Escape");
    await expect(name).toHaveCount(0);
  });

  test("accounts lists every account including hidden ones", async ({ page }) => {
    await page.goto("/settings/accounts");
    // Budget accounts, then the investment accounts
    await expect(page.getByText(/1–6 of 6$/)).toBeVisible();
    await expect(row(page, "Old Credit Card")).toBeVisible();
    await expect(row(page, "TFSA").getByRole("checkbox", { name: "Investment account" })).toBeChecked();
    await expect(row(page, "Chequing").getByRole("checkbox", { name: "Investment account" })).not.toBeChecked();

    await expectSnapshots(page, "settings-accounts");
  });

  test("vendors lists vendors except deleted ones", async ({ page }) => {
    await page.goto("/settings/vendors");
    await expect(page.getByText(/1–3 of 3$/)).toBeVisible();
    await expect(row(page, "FreshMart")).toBeVisible();
    await expect(row(page, "Closed Diner"), "deleted vendor").toHaveCount(0);

    await expectSnapshots(page, "settings-vendors");
  });

  test("users lists the household, no open links and your passkey", async ({ page }) => {
    await page.goto("/settings/users");
    await expect(page.getByText("tester@example.com (you)")).toBeVisible();
    await expect(page.getByText("Joined Dec 20, 2022 · 1 passkey · last sign-in Dec 20, 2022")).toBeVisible();
    // No Reset link or Remove on your own row
    await expect(page.getByRole("list", { name: "Household" }).getByRole("button")).toHaveCount(0);
    await expect(page.getByText("No open links.")).toBeVisible();
    // The saved session registered with this passkey; the only one can't be removed
    const yours = page.getByRole("list", { name: "Your passkeys" });
    await expect(yours.getByRole("listitem")).toHaveCount(1);
    await expect(yours).toContainText("Signed in with it");
    await expect(yours.getByRole("button", { name: "Remove Passkey" })).toBeDisabled();

    await expectSnapshots(page, "settings-users");
  });

  test("display sets the row density of every table, per device", async ({ page }) => {
    // Seven full page loads: about 15s alone, but over 30s while other workers load the CPU
    test.slow();
    // The height of the first data row
    const rowHeight = async () => {
      const box = await page
        .getByRole("grid")
        .getByRole("row")
        .filter({ has: page.getByRole("gridcell") })
        .first()
        .boundingBox();
      return box.height;
    };

    await page.goto("/settings/display");
    const density = page.getByRole("combobox", { name: "Row density" });
    await expect(density, "compact unless chosen otherwise").toHaveText("Compact");
    await expectSnapshots(page, "settings-display");

    await page.goto("/transactions");
    await expect(page.getByRole("gridcell", { name: "Mon, Dec 19, 2022" })).toBeVisible();
    const compact = await rowHeight();

    await page.goto("/settings/display");
    await density.click();
    await page.getByRole("option", { name: "Comfortable" }).click();
    await expect(density).toHaveText("Comfortable");

    // It applies to every grid, and survives a reload (it is saved in the browser)
    for (const path of ["/transactions", "/envelope-transfer", "/settings/vendors"]) {
      await page.goto(path);
      await expect(page.getByRole("grid").getByRole("gridcell").first()).toBeVisible();
      expect(await rowHeight(), `row height on ${path}`).toBeGreaterThan(compact);
    }
    await page.goto("/settings/display");
    await expect(density).toHaveText("Comfortable");
  });
});

// The budget assistant answers from the mock model (ASSISTANT_PROVIDER=mock):
// "accounts" makes it call list_accounts, then it says how many items came back
test.describe("assistant", { tag: "@assistant" }, () => {
  // Desktop: a drawer beside the page
  const panel = (page) => page.getByRole("complementary", { name: "Assistant" });
  const ask = async (container, text) => {
    await container.getByRole("textbox").fill(text);
    await container.getByRole("textbox").press("Enter");
  };

  test("answers with a read tool call, which stays collapsed", async ({ page }) => {
    await page.goto("/");
    await expect(row(page, "Rent")).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(panel(page)).toBeVisible();
    // The page stays usable beside it
    await expect(row(page, "Rent")).toBeVisible();

    await ask(panel(page), "What are my accounts?");
    await expect(panel(page).getByText("What are my accounts?")).toBeVisible();
    await expect(panel(page).getByText("Looked up accounts")).toBeVisible();
    await expect(panel(page).getByText(/The lookup returned \d+ item/)).toBeVisible();
    // Collapsed: the tool's result isn't on show
    await expect(panel(page).getByText("Chequing")).toBeHidden();
  });

  test("says where questions go before the first one, and again for a model from another company", async ({ page }) => {
    await page.route("**/api/assistant", async (route) => {
      const response = await route.fetch();
      const assistant = await response.json();
      const second = { ...assistant.models[0], id: "second", label: "Second model", service: "OpenAI" };
      await route.fulfill({ response, json: { ...assistant, models: [...assistant.models, second] } });
    });
    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("assistantAgreedServices"));
    await page.reload();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(panel(page)).toContainText("it goes to Anthropic, the AI service");
    await expect(panel(page).getByRole("textbox")).toHaveCount(0);

    await panel(page).getByRole("button", { name: "Not now" }).click();
    await expect(panel(page)).toBeHidden();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await panel(page).getByRole("button", { name: "OK, let's go" }).click();
    await expect(panel(page).getByRole("textbox")).toBeVisible();

    // Another company's model asks again; Not now stays with the first one
    const pickSecond = async () => {
      await panel(page).getByRole("combobox", { name: "Model" }).click();
      await page.getByRole("option", { name: "Second model" }).click();
      await expect(panel(page)).toContainText("it goes to OpenAI, the AI service");
    };
    await pickSecond();
    await panel(page).getByRole("button", { name: "Not now" }).click();
    await expect(panel(page).getByRole("combobox", { name: "Model" })).not.toContainText("Second model");
    await pickSecond();
    await panel(page).getByRole("button", { name: "OK, let's go" }).click();
    await expect(panel(page).getByRole("combobox", { name: "Model" })).toContainText("Second model");

    // Both are remembered
    await page.reload();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(panel(page).getByRole("textbox")).toBeVisible();
  });

  test("an answer can be reported, with or without its text", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "What are my accounts?");
    const report = panel(page).getByRole("button", { name: "Report this answer" });
    const form = page.getByRole("dialog", { name: "Report this answer" });
    const sentAfter = async (action) => {
      const sent = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/api/feedback"));
      await action();
      return (await sent).postDataJSON();
    };
    const send = () => form.getByRole("button", { name: "Send" }).click();

    // No comment needed
    await report.click();
    await expect(form).toContainText(/The lookup returned \d+ item/);
    expect(await sentAfter(send)).toMatchObject({
      kind: "answerWrong",
      message: "It's wrong",
      answer: expect.stringMatching(/The lookup returned \d+ item/),
    });
    await expect(form).toBeHidden();

    await report.click();
    await form.getByRole("button", { name: "It's harmful or offensive" }).click();
    await form.getByRole("textbox", { name: "Your feedback" }).fill("Rude");
    await form.getByRole("checkbox", { name: /The answer/ }).uncheck();
    const body = await sentAfter(send);
    expect(body).toMatchObject({ kind: "answerHarmful", message: "Rude" });
    expect(body).not.toHaveProperty("answer");
  });

  test("the drawer can be resized with the pointer and keyboard, and remembers its width", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    const handle = panel(page).getByRole("separator", { name: "Resize assistant panel" });
    const initialWidth = Number(await handle.getAttribute("aria-valuenow"));
    const bounds = await handle.boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x - 64, bounds.y + bounds.height / 2);
    await page.mouse.up();
    await expect
      .poll(async () => Number(await handle.getAttribute("aria-valuenow")))
      .toBeGreaterThan(initialWidth + 32);

    const pointerWidth = Number(await handle.getAttribute("aria-valuenow"));
    await handle.focus();
    await page.keyboard.press("ArrowRight");
    await expect(handle).toHaveAttribute("aria-valuenow", String(pointerWidth - 16));
    const savedWidth = await handle.getAttribute("aria-valuenow");

    await page.reload();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(
      panel(page).getByRole("separator", { name: "Resize assistant panel" }),
    ).toHaveAttribute("aria-valuenow", savedWidth);
  });

  test("the conversation survives navigating and closing; New chat clears it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "Any vendors?");
    await expect(panel(page).getByText("Looked up vendors")).toBeVisible();

    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(page).toHaveURL(/\/transactions/);
    await expect(panel(page).getByText("Any vendors?")).toBeVisible();

    await panel(page).getByRole("button", { name: "Close assistant" }).click();
    await expect(panel(page)).toBeHidden();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(panel(page).getByText("Looked up vendors")).toBeVisible();

    await panel(page).getByRole("button", { name: "New chat" }).click();
    await expect(panel(page).getByText("Any vendors?")).toBeHidden();
    await expect(panel(page).getByText("Looked up vendors")).toBeHidden();
  });

  test("while a reply streams, Stop takes the send button's place and the toolbar keeps its layout", async ({ page }) => {
    // Hold the request, so the panel stays in its streaming state
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route("**/api/assistant/chat", async (route) => {
      await held;
      await route.continue();
    });
    // A second model shows the model picker, the toolbar's third item
    await page.route("**/api/assistant", async (route) => {
      const response = await route.fetch();
      const assistant = await response.json();
      const second = { ...assistant.models[0], id: "second", label: "Second model" };
      await route.fulfill({ response, json: { ...assistant, models: [...assistant.models, second] } });
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "Any vendors?");

    const stop = panel(page).getByRole("button", { name: "Stop" });
    await expect(stop).toBeVisible();
    const composer = await panel(page).locator('[class*="MuiChatComposer-root"]').boundingBox();
    const attach = await panel(page).locator('[class*="MuiChatComposer-attachButton"]').boundingBox();
    const picker = await panel(page).getByText("claude-sonnet-5-5").boundingBox();
    const stopBox = await stop.boundingBox();
    // Stop at the right end, the attach button still right after the picker
    expect(composer.x + composer.width - (stopBox.x + stopBox.width)).toBeLessThan(24);
    expect(attach.x - (picker.x + picker.width)).toBeLessThan(32);

    release();
    await expect(panel(page).getByText("Looked up vendors")).toBeVisible();
    await expect(stop).toHaveCount(0);
  });

  test.describe("when the request fails", () => {
    // The route's own 500 is expected
    test.use({ allowedProblems: /500/ });

    test("an error line shows the backend's message", async ({ page }) => {
      await page.route("**/api/assistant/chat", (route) =>
        route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Model unavailable" }) }),
      );
      await page.goto("/");
      await page.getByRole("button", { name: "Open assistant" }).click();
      await ask(panel(page), "Hello");
      await expect(panel(page).getByRole("alert")).toContainText("Model unavailable");
    });

    test("a model call that fails mid-chat says why", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Open assistant" }).click();
      await ask(panel(page), "boom");
      // The mock model throws; the route sends its message, not "An error occurred."
      await expect(panel(page).getByRole("alert")).toContainText("The assistant failed: mock model failure");
      await expect(panel(page).getByRole("alert")).not.toContainText("failed: The assistant failed");
      // Shown just above the composer
      const [alert, input] = await Promise.all([panel(page).getByRole("alert").boundingBox(), panel(page).getByRole("textbox").boundingBox()]);
      expect(alert.y + alert.height).toBeLessThanOrEqual(input.y);
    });
  });

  // The mock asks with ask_question, then says which answers it got
  test("asks a question on a card, answered by a tap", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "help me pick an envelope");
    const card = panel(page).getByRole("group", { name: /^Which envelope should the \$54\.20/ });
    await expect(card.getByRole("button", { name: /^Groceries ?Recommended/ })).toBeVisible();
    await expect(card.getByText("Or type your own answer below.")).toBeVisible();
    await card.getByRole("button", { name: /^Dining Out/ }).click();

    await expect(panel(page).getByText("You picked Dining Out.")).toBeVisible();
    // The card keeps the question and the answer, with nothing left to tap
    await expect(card.getByText("Dining Out", { exact: true })).toBeVisible();
    await expect(card.getByText("Groceries")).toHaveCount(0);
    await expect(card.getByRole("button")).toHaveCount(0);
  });

  test("a question can take several answers", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "help me pick an envelope");
    await panel(page).getByRole("button", { name: /^Groceries/ }).click();
    await expect(panel(page).getByText("You picked Groceries.")).toBeVisible();
    await ask(panel(page), "help me pick some bills");
    const card = panel(page).getByRole("group", { name: /^Which of these bills/ });
    const send = card.getByRole("button", { name: "Send" });
    // The whole card is in view without scrolling
    await expect(card.getByText("Or type your own answer below.")).toBeInViewport();
    await expect(send).toBeDisabled();
    await card.getByRole("checkbox", { name: /^Car insurance/ }).click();
    await card.getByRole("checkbox", { name: /^Streaming/ }).click();
    await card.getByRole("checkbox", { name: /^Phone/ }).click();
    await card.getByRole("checkbox", { name: /^Streaming/ }).click();
    await expect(card.getByRole("checkbox", { name: /^Streaming/ })).not.toBeChecked();
    await send.click();
    await expect(panel(page).getByText("You picked Phone and Car insurance.")).toBeVisible();
  });

  test("several questions asked at once are answered one by one", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "help me plan my pay");
    const cards = panel(page).getByRole("group");
    await expect(cards.getByText("1 of 3")).toBeVisible();
    await expect(cards).toHaveCount(1);
    await cards.getByRole("button", { name: /^Every two weeks/ }).click();
    await expect(cards.getByText("2 of 3")).toBeVisible();
    await cards.getByRole("button", { name: /^A bonus/ }).click();
    // The reply waits for the last answer
    await expect(cards.getByText("3 of 3")).toBeVisible();
    await expect(panel(page).getByText(/^You picked/)).toHaveCount(0);
    await cards.getByRole("button", { name: "Chequing" }).click();
    await expect(panel(page).getByText("You picked Every two weeks and A bonus and Chequing.")).toBeVisible();
    await expect(cards).toHaveCount(3);
  });

  test("a question can be answered by typing instead, also after a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open assistant" }).click();
    await ask(panel(page), "help me pick an envelope");
    const card = panel(page).getByRole("group", { name: /^Which envelope should the \$54\.20/ });
    await expect(card.getByRole("button")).toHaveCount(3);
    // The saved question still waits
    await expect(panel(page).getByRole("button", { name: "Stop" })).toHaveCount(0);
    await page.reload();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(card.getByRole("button")).toHaveCount(3);

    await ask(panel(page), "neither, what are my accounts?");
    await expect(panel(page).getByText(/The lookup returned \d+ item/)).toBeVisible();
    await expect(card).toBeVisible();
    await expect(card.getByRole("button")).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 480, height: 1120 } });

    test("opens as a full-screen dialog", async ({ page }) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Open assistant" }).click();
      const dialog = page.getByRole("dialog", { name: "Assistant" });
      await expect(dialog).toBeVisible();
      await ask(dialog, "What are my accounts?");
      await expect(dialog.getByText("Looked up accounts")).toBeVisible();
      await expect(dialog.getByText(/The lookup returned \d+ item/)).toBeVisible();
      await dialog.getByRole("button", { name: "Close assistant" }).click();
      await expect(dialog).toBeHidden();
    });
  });
});

test("unknown routes show the error page in the app layout",{ tag: "@layout" }, async ({
  page,
}) => {
  await page.goto("/does-not-exist");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await expect(page.getByText("Sorry, we couldn't find that page.")).toBeVisible();
  await expect(page).toHaveScreenshot("error-404.png", { fullPage: true });

  await page.getByRole("link", { name: "Back to the dashboard" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeHidden();
});

// A page's code that can't be fetched, e.g. an old chunk after an update
test.describe("when a page's code fails to load", { tag: "@layout" }, () => {
  test.use({ allowedProblems: /Failed to load resource|Failed to fetch dynamically imported module/ });

  for (const from of ["a link", "its address"])
    test(`the error page shows, opened from ${from}`, async ({ page }) => {
      await page.route("**/src/Pages/Portfolio/index.js*", (route) => route.abort());
      // The usage analytics count it, by the page and the error's type
      const crash = page.waitForRequest("**/api/usage/crash");
      if (from === "a link") {
        await page.goto("/reports/account");
        await page.getByRole("link", { name: "Portfolio" }).click();
      } else await page.goto("/portfolio");
      await expect(page.getByRole("heading", { name: "Oops!" })).toBeVisible();
      expect((await crash).postDataJSON()).toMatchObject({ page: "Portfolio", type: "TypeError" });
    });
});

// Usage analytics (docs/code/usage.md), on in the e2e backend
test("opening a page counts it, by its name only", { tag: "@layout" }, async ({ page }) => {
  const visits = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/usage")) visits.push(request.postDataJSON());
  });
  await page.goto("/transactions");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.goto("/settings/accounts?account=Rent");
  // The dev server runs each effect twice (StrictMode), so each may show twice
  const different = () => [...new Set(visits.map((visit) => JSON.stringify(visit)))].map((visit) => JSON.parse(visit));
  await expect.poll(different).toEqual([
    { page: "Transactions", today: "2022-12-20" },
    { page: "Settings > Accounts", today: "2022-12-20" },
  ]);
});

// "Can't reach the server" (docs/features/server-unreachable.md): requests that
// get no answer, or a proxy's page, instead of the backend's. Chromium logs
// each failed request, and the stream's, as a console error.
// The e2e backend's FEEDBACK_SOURCE=mock says comments can be sent, and sends
// nothing
test.describe("Send feedback", { tag: "@layout" }, () => {
  const openForm = async (page) => {
    await page.getByRole("button", { name: "Send feedback" }).click();
    const form = page.getByRole("dialog", { name: "Send feedback" });
    await expect(form).toBeVisible();
    return form;
  };

  test("sends the comment with what the form says goes along", async ({ page }) => {
    await page.goto("/transactions");
    const form = await openForm(page);
    await expect(form.getByRole("definition")).toHaveText([
      `${TEST_USER_EMAIL}, localhost budget`,
      "Transactions",
      new RegExp(`^v${version.replaceAll(".", "\\.")}, Chrome on \\w+, 1440 × 900$`),
    ]);
    const send = form.getByRole("button", { name: "Send" });
    await expect(send).toBeDisabled();
    await form.getByRole("button", { name: "An idea" }).click();
    const comment = form.getByRole("textbox", { name: "Your feedback" });
    await expect(comment).toHaveAttribute("placeholder", "What would make this easier or better?");
    await comment.fill("Could Groceries be at the top?");
    const sent = page.waitForRequest((request) => request.method() === "POST" && request.url().endsWith("/api/feedback"));
    await send.click();
    expect((await sent).postDataJSON()).toEqual({
      kind: "idea",
      message: "Could Groceries be at the top?",
      page: "Transactions",
      app: expect.stringContaining(`v${version}, Chrome on `),
    });
    await expect(page.getByText("Sent to the team. Thank you, this really helps!")).toBeVisible();
    await expect(form).toHaveCount(0);
  });

  test("an install that sends nothing opens GitHub with only the version", async ({ page }) => {
    await page.route("**/api/feedback", (route) => route.fulfill({ json: { enabled: false } }));
    await page.goto("/");
    const dialog = await openForm(page);
    await expect(dialog.getByText("Anyone can read what you post")).toBeVisible();
    const href = await dialog.getByRole("link", { name: "Open GitHub" }).getAttribute("href");
    expect(new URL(href).searchParams.get("body").trim()).toBe(`Open Envelopes v${version}`);
  });

  test.describe("on a phone, when it can't be sent", () => {
    // As low as the cover screen gets with the keyboard up
    test.use({ viewport: { width: 480, height: 560 }, allowedProblems: /502/ });

    test("the words stay in the form, to try again", async ({ page }) => {
      await page.route("**/api/feedback", (route) =>
        route.request().method() === "POST"
          ? route.fulfill({ status: 502, json: { error: "The feedback couldn't be sent." } })
          : route.continue(),
      );
      await page.goto("/");
      await page.getByRole("button", { name: "toggle sidebar" }).click();
      const form = await openForm(page);
      const comment = form.getByRole("textbox", { name: "Your feedback" });
      await comment.fill("The list jumps.");
      // A tap beside the form doesn't close it once something is typed
      await page.mouse.click(2, 2);
      await form.getByRole("button", { name: "Send" }).click();
      await expect(form.getByRole("alert")).toContainText("That didn't go through. Your words are still here");
      await expect(comment).toHaveValue("The list jumps.");
      await expect(form.getByRole("button", { name: "Copy" })).toBeInViewport({ ratio: 1 });
      await page.unroute("**/api/feedback");
      await form.getByRole("button", { name: "Try again" }).click();
      await expect(page.getByText("Sent to the team.")).toBeVisible();
    });
  });

  test.describe("from the error page", () => {
    test.use({ allowedProblems: /500|Something broke/ });

    test("the error's message goes along", async ({ page }) => {
      await page.route("**/api/vendor", (route) => route.fulfill({ status: 500, json: { error: "Something broke" } }));
      await page.goto("/settings/vendors");
      await page.getByRole("button", { name: "Tell us what happened" }).click();
      const form = page.getByRole("dialog", { name: "Send feedback" });
      await expect(form.getByRole("definition").nth(1)).toHaveText("/settings/vendors");
      await expect(form.getByRole("definition").last()).toHaveText("500: Something broke");
    });
  });
});

test.describe("when the server can't be reached", { tag: "@layout" }, () => {
  test.use({ allowedProblems: /Failed to load resource|EventSource failed|HTTP 50[24]|HTTP 401/ });

  test("opening the app shows what to check and this device's copies, then comes back by itself", async ({ page }) => {
    test.slow();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    await putDeviceCopies(page, {
      currentInstallID: "this-budget",
      installs: {
        "this-budget": ["budget-2022-12-20-0302.sql.gz", "budget-2022-12-12-0301.sql.gz"],
        "old-budget": ["budget-2022-01-05-0300.sql.gz"],
      },
    });
    await page.route("**/api/**", (route) => route.abort());
    await page.reload();

    await expect(page.getByRole("heading", { name: "Can't reach the server" })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByText("If it runs in Docker (Docker Desktop on a computer), is Docker running?")).toBeVisible();
    const thisBudget = page.getByRole("list", { name: "Copies of this budget" });
    await expect(thisBudget.getByRole("listitem")).toHaveText([/^today, 3:02 a\.m\./, /^Dec 12, 3:01 a\.m\./]);
    await expect(page.getByRole("list", { name: "Copies of another budget" }).getByRole("listitem")).toHaveCount(1);

    const download = page.waitForEvent("download");
    await thisBudget.getByRole("button", { name: "Save the copy from today, 3:02 a.m. to a file" }).click();
    expect((await download).suggestedFilename()).toBe("budget-2022-12-20-0302.sql.gz.enc");

    // The server is back: the screen notices within its 10-second check
    await page.unrouteAll({ behavior: "wait" });
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Can't reach the server" })).toBeHidden();
  });

  test("a proxy's 502 page counts as the server being unreachable", async ({ page }) => {
    await page.route("**/api/**", (route) =>
      route.fulfill({ status: 502, contentType: "text/html", body: "<html><body>502 Bad Gateway</body></html>" }),
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Can't reach the server" })).toBeVisible();
    await expect(page.getByText("This device has no backup copies.")).toBeVisible();
  });

  test("the sign-in dialog says so instead of offering a passkey", async ({ page }) => {
    // Signed out (the dialog opens), and then the server goes
    await page.route("**/api/user", (route) => route.fulfill({ status: 401, json: {} }));
    await page.route("**/api/register/open", (route) => route.abort());
    await page.goto("/");
    const dialog = page.getByRole("presentation").filter({ has: page.getByRole("heading", { name: "Can't reach the server" }) });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeHidden();

    // Try again asks once more; the server is back, so the form shows
    await page.unroute("**/api/register/open");
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to Open Envelopes" })).toBeVisible();
  });
});

// The page's CSS color-scheme follows the mode shown in the app, not only the
// system's, so the browser's own scroll bars match it (Theme/AppCssBaseline.jsx)
test.describe("the scroll bars follow the app's light or dark mode", { tag: "@layout" }, () => {
  test.use({ colorScheme: "dark" });
  const pageScheme = (page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);

  test("dark on a dark system, light once light is chosen in the app", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    expect(await pageScheme(page)).toBe("dark");
    // Material UI keeps the chosen mode here (Settings > Display sets it)
    await page.evaluate(() => localStorage.setItem("mui-mode", "light"));
    await page.reload();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await expect.poll(() => pageScheme(page)).toBe("light");
    await page.evaluate(() => localStorage.removeItem("mui-mode"));
  });
});

// The getting-started checklist (the button in the bottom-right corner). The seed is a set-up
// budget, so it never shows by itself: these answer GET /api/setup-progress
// as an unfinished budget's would, and the starter POSTs with made-up rows
// (their real inserts are the backend's unit tests). Nothing is saved, so
// Undo is only read, never clicked: its step names IDs that aren't real.
test.describe("getting started", { tag: "@getting-started" }, () => {
  const NEW_BUDGET = {
    hasAccount: false,
    hasBalance: false,
    hasEnvelopes: false,
    hasBudgets: false,
    hasPay: false,
    hasGotPaid: false,
  };
  // Accounts with money in them, and envelopes with amounts: those steps done
  const WITH_ACCOUNTS = { hasAccount: true, hasBalance: true };
  const WITH_ENVELOPES = { hasEnvelopes: true, hasBudgets: true };
  // Set up, with every optional step left (the e2e updater doesn't report,
  // so there are six: no updates step; the test user chose no colours)
  const SET_UP = {
    ...WITH_ACCOUNTS,
    ...WITH_ENVELOPES,
    hasPay: true,
    hasGotPaid: true,
    hasTransactions: true,
    hasNetWorth: false,
    hasPortfolio: false,
    hasHousehold: false,
    appInstalled: false,
    inviteToured: false,
    hasAskedAssistant: false,
    skipped: [],
  };
  const NEXT_STEP_IDS = ["assistant", "theme", "install", "netWorth", "portfolio", "invite"];
  const checklist = (page) => page.getByRole("dialog", { name: "Getting started" });
  // The checklist once set up, and its button then
  const setUpChecklist = (page) => page.getByRole("dialog", { name: /^You're set up/ });
  const optionalFab = (page) => page.getByRole("button", { name: /^Optional steps, \d of \d done$/ });
  // The button in the bottom-right corner that opens and closes it
  const fab = (page) => page.getByRole("button", { name: /^Getting started, \d of 5 done$/ });
  // The checklist doesn't open by itself: the welcome comes first (a faked,
  // welcomed user doesn't see it), so a test opens it from its button
  const openChecklist = async (page) => {
    await fab(page).click();
    await expect(checklist(page)).toBeVisible();
  };
  // Answers the progress from `state.progress`, which a test may change, and
  // a skip (PATCH, recorded in `state.patches`) as the backend would
  const answerProgress = async (page, progress, userFlags) => {
    const state = { progress, patches: [], user: await fakeGettingStartedUser(page, userFlags) };
    await page.route("**/api/setup-progress", (route) => {
      if (route.request().method() !== "PATCH") return route.fulfill({ json: state.progress });
      const body = route.request().postDataJSON();
      state.patches.push(body);
      const before = state.progress.skipped ?? [];
      const skipped = !("step" in body)
        ? []
        : body.skipped
          ? [...before.filter((id) => id !== body.step), body.step]
          : before.filter((id) => id !== body.step);
      state.progress = { ...state.progress, skipped };
      return route.fulfill({ json: { skipped } });
    });
    return state;
  };
  const undoTooltip = async (page) => {
    await page.getByRole("button", { name: "Undo" }).hover();
    return page.getByRole("tooltip");
  };

  test("opens from its button, with a line on how it works, and stays open on other pages", async ({ page }) => {
    await answerProgress(page, NEW_BUDGET);
    await page.goto("/");
    await expect(fab(page)).toHaveAccessibleName("Getting started, 0 of 5 done");
    // The welcome answers first, so nothing pops up by itself for a welcomed user
    await expect(checklist(page)).toBeHidden();
    await expect(fab(page)).toHaveAttribute("aria-expanded", "false");
    await fab(page).click();
    await expect(checklist(page)).toBeVisible();
    await expect(checklist(page)).toContainText("0 of 5 done");
    await expect(checklist(page)).toContainText("Start with step 1: choose Show me and we'll do it together.");
    await expect(fab(page)).toHaveAttribute("aria-expanded", "true");
    // The accounts step is open, with no starter accounts: its text and Show me
    await expect(checklist(page).getByText("Add your first account with today's balance.")).toBeVisible();
    await expect(checklist(page).getByRole("button", { name: "Add starter accounts" })).toHaveCount(0);
    // Only the open step shows its buttons; every step's title starts its tour
    await expect(checklist(page).getByRole("button", { name: "Add starter envelopes" })).toHaveCount(0);
    // (each setup step's circle holds its number, and the steps after the
    // open one say "Show me" at their end)
    await expect(checklist(page).getByRole("tab")).toHaveText([
      /Add your first account$/,
      /Set your payShow me$/,
      /Set up your envelopesShow me$/,
      /Fill your envelopesShow me$/,
      /Add your first transactionShow me$/,
    ]);

    // The checklist links to no page
    await expect(checklist(page).getByRole("link")).toHaveCount(0);
    // It sits in a corner, so it stays open on the pages the menu opens
    await page.getByRole("link", { name: "Transactions" }).first().click();
    await expect(page).toHaveURL(/\/transactions$/);
    await expect(checklist(page)).toBeVisible();

    await checklist(page).getByRole("button", { name: "Close getting started" }).click();
    await expect(checklist(page)).toBeHidden();
    await expect(fab(page)).toHaveAttribute("aria-expanded", "false");
    await fab(page).click();
    await expect(checklist(page)).toBeVisible();
    await fab(page).click();
    await expect(checklist(page)).toBeHidden();
  });

  // The tour (driver.js, Components/GettingStarted/tour.js): its popover is a
  // dialog named by the stop's title, and the element it points at has the
  // class driver.js gives it. It runs without animation: driver.js times
  // its moves with Date.now(), which the tests' fixed clock stops, so with
  // animation the highlight never left the first stop
  const stop = (page, title) => page.getByRole("dialog", { name: title, exact: true });
  const highlighted = (page) => page.locator(".driver-active-element");
  const focusInTour = (page) =>
    page.evaluate(() => Boolean(document.activeElement?.closest(".driver-popover")));
  // The tour's own button (TourPanel.jsx), in the getting-started button's
  // place while a tour is on, and the list it opens
  const tourButton = (page) => page.locator('[data-tour="tour-button"]');
  const tourList = (page) => page.getByRole("dialog", { name: "The tour" });
  // A link stop has no Next: it is the user's turn to follow the highlighted
  // link, and Take me there does it for them
  const followLink = async (page, title) => {
    await expect(stop(page, title)).toBeVisible();
    await expect(stop(page, title).getByRole("button", { name: "Next" })).toHaveCount(0);
    await expect(stop(page, title)).toContainText("Your turn");
    await expect(stop(page, title).getByRole("button", { name: "Take me there" })).toBeVisible();
    await highlighted(page).click();
  };

  test("Show me and the title tour to Settings › Accounts, page by page, and the button comes back", async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await answerProgress(page, NEW_BUDGET);
    await page.goto("/");
    await openChecklist(page);
    await checklist(page).getByRole("button", { name: "Show me" }).click();
    // The checklist and its button step aside for the tour's button
    await expect(checklist(page)).toBeHidden();
    await expect(fab(page)).toHaveCount(0);
    await expect(tourButton(page)).toHaveText("Tour · 1 of 6");

    await expect(stop(page, "Settings")).toContainText("1 of 6");
    await expect(highlighted(page)).toHaveAttribute("data-tour", "menu-settings");
    expect(await focusInTour(page)).toBe(true);
    // The user follows the link; the next stop waits for its page
    await followLink(page, "Settings");
    await expect(page).toHaveURL(/\/settings$/);
    await expect(highlighted(page)).toHaveAttribute("data-tour", "settings-accounts");
    // Or lets the tour follow it
    await stop(page, "Accounts").getByRole("button", { name: "Take me there" }).click();
    await expect(page).toHaveURL(/\/settings\/accounts$/);
    await expect(stop(page, "Your accounts")).toBeVisible();
    await expect(highlighted(page)).toHaveAttribute("data-tour", "accounts-table");
    // Only links before it: nothing to go back to
    await expect(stop(page, "Your accounts").getByRole("button", { name: "Back" })).toBeDisabled();
    await stop(page, "Your accounts").getByRole("button", { name: "Next" }).click();
    await expect(highlighted(page)).toHaveAttribute("data-field", "startingBalance");
    await stop(page, "Starting Balance").getByRole("button", { name: "Back" }).click();
    await expect(stop(page, "Your accounts")).toBeVisible();
    await stop(page, "Your accounts").getByRole("button", { name: "Next" }).click();
    await stop(page, "Starting Balance").getByRole("button", { name: "Next" }).click();
    // The user's turn: no Next, and Skip this bit moves on without them
    const yourTurn = stop(page, "Add your first account");
    await expect(yourTurn).toContainText("5 of 6");
    await expect(yourTurn).toContainText("Your turn");
    await expect(yourTurn.getByRole("button", { name: "Next" })).toHaveCount(0);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: testInfo.outputPath("tour-your-turn.png") });
    await yourTurn.getByRole("button", { name: "Skip this bit" }).click();
    await expect(stop(page, "All set 🎉")).toContainText("6 of 6");
    await stop(page, "All set 🎉").getByRole("button", { name: "Done" }).click();

    await expect(stop(page, "All set 🎉")).toBeHidden();
    await expect(fab(page)).toBeFocused();
    // The checklist is back when the tour ends
    await expect(checklist(page)).toBeVisible();
    // It can be taken again from the step's title; Escape pauses it, and
    // its button resumes it or ends it
    await checklist(page).getByRole("tab", { name: "Add your first account" }).click();
    await expect(checklist(page)).toBeHidden();
    await expect(stop(page, "Your accounts")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(stop(page, "Your accounts")).toBeHidden();
    await expect(fab(page)).toHaveCount(0);
    await expect(tourButton(page)).toHaveText("Resume tour");
    await tourButton(page).click();
    await expect(stop(page, "Your accounts")).toBeVisible();
    await tourButton(page).click();
    await tourList(page).getByRole("button", { name: "End tour" }).click();
    await expect(stop(page, "Your accounts")).toBeHidden();
    await expect(tourButton(page)).toHaveCount(0);
    await expect(fab(page)).toBeVisible();
    await expect(checklist(page)).toBeVisible();
  });

  test("a done setup step's title starts its tour again; the x pauses it at a middle stop, and End tour ends it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS });
    await page.goto("/");
    await openChecklist(page);
    await expect(checklist(page)).toContainText("1 of 5 done");
    await checklist(page).getByRole("tab", { name: "Add your first account" }).click();
    await expect(checklist(page)).toBeHidden();
    await expect(stop(page, "Settings")).toContainText("1 of 6");
    await followLink(page, "Settings");
    await expect(highlighted(page)).toHaveAttribute("data-tour", "settings-accounts");
    await followLink(page, "Accounts");
    await expect(stop(page, "Your accounts")).toBeVisible();
    await stop(page, "Your accounts").getByRole("button", { name: "Pause tour" }).click();
    await expect(stop(page, "Your accounts")).toBeHidden();
    await expect(page.locator(".driver-overlay")).toHaveCount(0);
    await expect(tourButton(page)).toHaveText("Resume tour");
    await expect(checklist(page)).toBeHidden();
    // Paused, the small button beside it opens the list
    await page.getByRole("button", { name: "The tour's list" }).click();
    await tourList(page).getByRole("button", { name: "End tour" }).click();
    await expect(fab(page)).toBeVisible();
    await expect(checklist(page)).toBeVisible();
  });

  // The demos run on the sample budget: the page reloads into it, and back
  // out of it for the set-up tours. Nothing reaches the server meanwhile
  const banner = (page) => page.locator('[data-tour="sample-banner"]');

  test("Track your net worth demos it on the sample budget, then Show me how to add mine sets up yours", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await answerProgress(page, SET_UP);
    await page.goto("/");
    await optionalFab(page).click();
    await setUpChecklist(page).getByRole("tab", { name: "Track your net worth" }).click();

    // The sample's Net Worth, with its RRSP, car and car loan
    await expect(page).toHaveURL(/\/networth$/, RELOADED);
    await expect(banner(page)).toBeVisible(RELOADED);
    const figures = stop(page, "Net worth");
    await expect(figures).toContainText("1 of 4");
    await expect(highlighted(page)).toHaveAttribute("data-tour", "net-worth-figures");
    await expect(page.getByRole("main").getByText("Car Loan").first()).toBeVisible();
    await figures.getByRole("button", { name: "Next" }).click();
    await stop(page, "Month by month").getByRole("button", { name: "Next" }).click();
    await stop(page, "Entries").getByRole("button", { name: "Next" }).click();
    const choice = stop(page, "Track yours?");
    await expect(choice.getByRole("button", { name: /^(Next|Done)$/ })).toHaveCount(0);
    await expect(highlighted(page)).toHaveAttribute("data-tour", "net-worth-add");
    await choice.getByRole("button", { name: "Show me how to add mine" }).click();

    // Your own Net Worth: the items, then your first entry
    await expect(banner(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/networth$/);
    const items = stop(page, "What you own and owe");
    await expect(items).toContainText("1 of 3", RELOADED);
    await expect(highlighted(page)).toHaveAttribute("data-tour", "net-worth-items");
    await items.getByRole("button", { name: "Next" }).click();
    const yourTurn = stop(page, "Add your first entry");
    await expect(yourTurn).toContainText("Your turn");
    await expect(highlighted(page)).toHaveAttribute("data-tour", "net-worth-table");
    await yourTurn.getByRole("button", { name: "Skip this bit" }).click();
    await expect(stop(page, "On the chart 🎉")).toContainText("3 of 3");
    await stop(page, "On the chart 🎉").getByRole("button", { name: "Done" }).click();
    await expect(setUpChecklist(page)).toBeVisible();
  });

  test("the Portfolio demo's Maybe later goes back to your own budget, with no tour and the checklist open", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await answerProgress(page, SET_UP);
    await page.goto("/transactions");
    await optionalFab(page).click();
    await setUpChecklist(page).getByRole("tab", { name: "Track your investments" }).click();

    // The sample's TFSA, with XEQT and VFV
    await expect(page).toHaveURL(/\/portfolio$/, RELOADED);
    await expect(banner(page)).toBeVisible(RELOADED);
    await expect(stop(page, "Your investments")).toContainText("1 of 4");
    await expect(page.getByRole("main").getByText("XEQT").first()).toBeVisible();
    for (const title of ["Your investments", "Its value over time", "Holdings and activity"])
      await stop(page, title).getByRole("button", { name: "Next" }).click();
    await expect(highlighted(page)).toHaveAttribute("data-tour", "portfolio-activity");
    await stop(page, "Track yours?").getByRole("button", { name: "Maybe later" }).click();

    await expect(page).toHaveURL(/\/$/, RELOADED);
    await expect(banner(page)).toHaveCount(0);
    await expect(optionalFab(page)).toBeVisible();
    await expect(page.locator(".driver-popover")).toHaveCount(0);
    await expect(setUpChecklist(page)).toBeVisible();
  });

  test("the Portfolio demo's Show me how to add mine: Investment first, the account, the first activity, then the funding envelope", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await answerProgress(page, SET_UP);
    await page.goto("/");
    await optionalFab(page).click();
    await setUpChecklist(page).getByRole("tab", { name: "Track your investments" }).click();
    await expect(stop(page, "Your investments")).toBeVisible(RELOADED);
    await expect(stop(page, "Your investments")).toContainText("three accounts");
    for (const title of ["Your investments", "Its value over time", "Holdings and activity"])
      await stop(page, title).getByRole("button", { name: "Next" }).click();
    await stop(page, "Track yours?").getByRole("button", { name: "Show me how to add mine" }).click();

    await expect(page).toHaveURL(/\/settings\/accounts$/, RELOADED);
    await expect(banner(page)).toHaveCount(0);
    // Investment first: an account's kind can't change once saved
    const first = stop(page, "Investment first");
    await expect(first).toContainText("1 of 8", RELOADED);
    await expect(highlighted(page)).toHaveAttribute("data-field", "investment");
    await first.getByRole("button", { name: "Next" }).click();
    // The seed has investment accounts: the account's stop is done already,
    // and waits for Next
    const account = stop(page, "Add your investment account");
    await expect(account).toContainText("Done ✓");
    await expect(highlighted(page)).toHaveAttribute("data-tour", "accounts-table");
    await account.getByRole("button", { name: "Next" }).click();
    await expect(stop(page, "Portfolio")).toContainText("added Portfolio to the menu");
    await followLink(page, "Portfolio");
    await expect(page).toHaveURL(/\/portfolio$/);
    // No activity yet (the progress says so): the user's turn
    const activity = stop(page, "What you have in it");
    await expect(activity).toContainText("Your turn");
    await expect(activity).toContainText("a deposit first");
    await expect(highlighted(page)).toHaveAttribute("data-tour", "portfolio-activity");
    await activity.getByRole("button", { name: "Skip this bit" }).click();
    // The funding envelope, if wanted
    const link = stop(page, "Link an envelope?");
    await expect(link).toContainText("5 of 8");
    await link.getByRole("button", { name: "Show me" }).click();
    await followLink(page, "Settings");
    await followLink(page, "Accounts");
    await expect(page).toHaveURL(/\/settings\/accounts$/);
    await expect(stop(page, "Funding envelope")).toContainText("8 of 8");
    await expect(highlighted(page)).toHaveAccessibleName("Funding envelope");
    // Choosing it opens its dialog and ends the tour
    await highlighted(page).click();
    await expect(page.getByRole("dialog", { name: /^Funding envelope: / })).toBeVisible();
    await expect(page.locator(".driver-popover")).toHaveCount(0);
  });

  test("finishing the invite tour (Done, or tapping Invite) ticks off Invite someone; closing it early doesn't", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const state = await answerProgress(page, SET_UP);
    let posts = 0;
    await page.route("**/api/setup-progress/invite-toured", (route) => {
      posts++;
      state.progress = { ...state.progress, inviteToured: true };
      return route.fulfill({ json: { inviteToured: true } });
    });
    // On Users already, so the tour has its two stops: what the link gives,
    // and what the invited person sees
    await page.goto("/settings/users");
    await optionalFab(page).click();
    await setUpChecklist(page).getByRole("tab", { name: "Invite someone" }).click();
    await expect(stop(page, "Invite someone")).toContainText("gives them their own account");
    await stop(page, "Invite someone").getByRole("button", { name: "Pause tour" }).click();
    await expect(stop(page, "Invite someone")).toBeHidden();
    await page.getByRole("button", { name: "The tour's list" }).click();
    await tourList(page).getByRole("button", { name: "End tour" }).click();
    // The checklist is back, with the step still open
    await setUpChecklist(page).getByRole("tab", { name: "Invite someone" }).click();
    await stop(page, "Invite someone").getByRole("button", { name: "Next" }).click();
    const preview = stop(page, "What they'll see 👀");
    await expect(preview.getByRole("img", { name: /^The invite page: Join the household's budget/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(preview).toBeHidden();
    await page.getByRole("button", { name: "The tour's list" }).click();
    await tourList(page).getByRole("button", { name: "End tour" }).click();
    expect(posts).toBe(0);
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 0 of 6 done");

    // Tapping the highlighted Invite button at the last stop finishes the
    // tour too, and opens its dialog, which says what the link gives
    await setUpChecklist(page).getByRole("tab", { name: "Invite someone" }).click();
    await stop(page, "Invite someone").getByRole("button", { name: "Next" }).click();
    await expect(preview).toBeVisible();
    await highlighted(page).click();
    await expect.poll(() => posts).toBe(1);
    const dialog = page.getByRole("dialog", { name: "Invite someone" });
    await expect(dialog).toContainText("The link gives them their own account");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    // This tab reads the progress again: the step is done
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 1 of 6 done");

    state.progress = { ...state.progress, inviteToured: false };
    await page.reload();
    await optionalFab(page).click();
    await setUpChecklist(page).getByRole("tab", { name: "Invite someone" }).click();
    await stop(page, "Invite someone").getByRole("button", { name: "Next" }).click();
    await preview.getByRole("button", { name: "Done" }).click();
    await expect.poll(() => posts).toBe(2);
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 1 of 6 done");
  });

  test("the install tour shows the browser's prompt with its popover once the browser offered one", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const state = await answerProgress(page, SET_UP);
    await page.route("**/api/setup-progress/installed", (route) => {
      state.progress = { ...state.progress, appInstalled: true };
      return route.fulfill({ json: { appInstalled: true } });
    });
    await page.goto("/");
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true });
      event.prompt = async () => {
        window.installPrompted = true;
      };
      event.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
      window.dispatchEvent(event);
    });
    await optionalFab(page).click();
    // The click on the step shows the prompt and the popover together, which
    // says what to choose in Chrome's box
    await setUpChecklist(page).getByRole("tab", { name: "Install the app" }).click();
    await expect(stop(page, "Install the app")).toContainText("Chrome is asking now");
    expect(await page.evaluate(() => window.installPrompted)).toBe(true);
    await stop(page, "Install the app").getByRole("button", { name: "Done" }).click();
    await expect(stop(page, "Install the app")).toBeHidden();
  });

  // A budget that has envelopes but no amounts yet: no examples to offer
  const WITH_OWN_ENVELOPES = { ...NEW_BUDGET, ...WITH_ACCOUNTS, hasPay: true, hasEnvelopes: true };

  test.describe("the envelopes tour on the cover screen", () => {
    test.use({ viewport: { width: 480, height: 1120 }, reducedMotion: "reduce" });

    test("goes through the menu to To Allocate and a card, then waits while you add one in its dialog", async ({ page }) => {
      await answerProgress(page, WITH_OWN_ENVELOPES);
      await page.goto("/");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      await expect(stop(page, "The menu")).toContainText("1 of 8");
      await page.locator('[data-tour="menu"]').click();
      await expect(highlighted(page)).toHaveAttribute("data-tour", "menu-settings");
      await followLink(page, "Settings");
      await expect(page).toHaveURL(/\/settings$/);
      await expect(highlighted(page)).toHaveAttribute("data-tour", "settings-budget");
      await followLink(page, "Budget Config");
      await expect(page).toHaveURL(/\/settings\/budget$/);
      await expect(highlighted(page)).toHaveAttribute("data-tour", "to-allocate");
      await stop(page, "To Allocate in Budget").getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "An envelope")).toContainText("5 of 8");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "card");
      await stop(page, "An envelope").getByRole("button", { name: "Next" }).click();
      const amounts = stop(page, "Give three their amounts");
      await expect(amounts).toContainText("Your turn");
      await amounts.getByRole("button", { name: "Skip this bit" }).click();
      // Your turn: + opens the envelope's dialog above the tour
      const yourTurn = stop(page, "Make one of your own");
      await expect(yourTurn).toContainText("Your turn");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "add-envelope");
      await highlighted(page).click();
      const dialog = page.getByRole("dialog", { name: "Add envelope" });
      await expect(dialog).toBeVisible();
      await expect(yourTurn).toBeHidden();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(yourTurn).toBeVisible();
    });
  });

  test.describe("the envelopes tour on the inner screen", () => {
    test.use({ viewport: { width: 875, height: 971 }, reducedMotion: "reduce" });

    test("uses the card stops with the assistant open, and the panel stays open", async ({ page }) => {
      await answerProgress(page, WITH_OWN_ENVELOPES);
      await page.goto("/");
      await page.getByRole("button", { name: "Open assistant" }).click();
      const panel = page.getByRole("complementary", { name: "Assistant" });
      await expect(panel).toBeVisible();
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      await followLink(page, "Settings");
      await expect(page).toHaveURL(/\/settings$/);
      await expect(highlighted(page)).toHaveAttribute("data-tour", "settings-budget");
      await followLink(page, "Budget Config");
      await expect(page).toHaveURL(/\/settings\/budget$/);
      await stop(page, "To Allocate in Budget").getByRole("button", { name: "Next" }).click();
      // The panel narrows the page: cards, not a Budget column
      await expect(stop(page, "An envelope")).toContainText("4 of 7");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "card");
      await expect(panel).toBeVisible();
    });
  });

  test.describe("the tour on a phone, in the dark", () => {
    test.use({ viewport: { width: 480, height: 1120 }, colorScheme: "dark", reducedMotion: "reduce" });

    test("Show me opens the menu, keeps the focus in the tour, and waits while Add Account's dialog is open", async ({ page }, testInfo) => {
      await answerProgress(page, NEW_BUDGET);
      await page.goto("/");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      await expect(stop(page, "The menu")).toContainText("1 of 6");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "menu");
      // The user opens the menu themselves: the tour moves on to its link,
      // inside the drawer, and the drawer leaves the focus in the tour
      await page.locator('[data-tour="menu"]').click();
      await expect(stop(page, "Settings")).toBeVisible();
      await expect(highlighted(page)).toHaveAttribute("data-tour", "menu-settings");
      expect(await focusInTour(page)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath("tour-menu.png") });
      await followLink(page, "Settings");
      await expect(page).toHaveURL(/\/settings$/);
      await expect(highlighted(page)).toHaveAttribute("data-tour", "settings-accounts");
      await followLink(page, "Accounts");
      await expect(page).toHaveURL(/\/settings\/accounts$/);
      await stop(page, "Your accounts").getByRole("button", { name: "Next" }).click();
      const yourTurn = stop(page, "Add your first account");
      await expect(yourTurn).toContainText("5 of 6");
      await page.screenshot({ path: testInfo.outputPath("tour-your-turn.png") });
      // Add Account's dialog opens above the tour, which steps aside; Escape
      // closes the dialog, not the tour
      await page.getByRole("button", { name: "Add Account" }).click();
      const dialog = page.getByRole("dialog", { name: "Add account" });
      await expect(dialog).toBeVisible();
      await expect(yourTurn).toBeHidden();
      await dialog.getByLabel("Name").click();
      await page.screenshot({ path: testInfo.outputPath("tour-dialog.png") });
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(yourTurn).toBeVisible();
    });
  });

  // Round 2's tour engine (tour.js): a waiting stop moves on by itself once
  // the user has done the thing, dialogs and their menus work above the
  // tour, and a stop can offer choices. Saving is faked: POST /api/account
  // answers with made-up IDs and the progress then has a balance
  test.describe("a waiting stop", () => {
    test.use({ reducedMotion: "reduce" });
    const fakeAccountSave = async (page, state) => {
      const sent = [];
      await page.route("**/api/account", (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        sent.push(route.request().postDataJSON());
        state.progress = { ...state.progress, hasAccount: true, hasBalance: true };
        return route.fulfill({ json: { insertId: 9001, startTransactionID: 9002 } });
      });
      return sent;
    };
    // Whether the waiting stop showed its tick (it lasts a moment)
    const watchForTick = (page) =>
      page.evaluate(() => {
        window.sawTick = false;
        new MutationObserver(() => {
          if (document.querySelector(".app-tour-your-turn.driver-popover-instruction-done")) window.sawTick = true;
        }).observe(document.body, { subtree: true, childList: true, attributes: true });
      });

    test("the accounts tour waits while you add your first account in the grid, then moves on by itself", async ({ page }, testInfo) => {
      const state = await answerProgress(page, NEW_BUDGET);
      const sent = await fakeAccountSave(page, state);
      await page.goto("/settings/accounts");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      await stop(page, "Your accounts").getByRole("button", { name: "Next" }).click();
      await stop(page, "Starting Balance").getByRole("button", { name: "Next" }).click();
      const yourTurn = stop(page, "Add your first account");
      await expect(yourTurn).toContainText("3 of 4");
      await expect(yourTurn).toContainText("Your turn");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "accounts-table");
      // Waiting: a tap on the dimmed page doesn't end the tour
      await page.mouse.click(5, 300);
      await expect(yourTurn).toBeVisible();

      await watchForTick(page);
      await page.getByRole("button", { name: "Add Account" }).click();
      // The new row's name cell takes the focus a moment after the click
      await expect(page.locator(".MuiDataGrid-row--editing input").first()).toBeFocused();
      await page.keyboard.type("Wallet");
      // The grid's text editor debounces input (~200ms): pause as a user
      // would, or the name is lost when the row saves
      await page.waitForTimeout(500);
      await page.keyboard.press("Tab");
      await page.keyboard.type("250");
      await page.waitForTimeout(500);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath("tour-new-row.png") });
      await page.keyboard.press("Enter");
      await expect.poll(() => sent).toEqual([expect.objectContaining({ accountName: "Wallet", startingBalance: 250 })]);

      // Saved: a tick, then the last stop by itself
      await expect(stop(page, "All set 🎉")).toContainText("4 of 4");
      expect(await page.evaluate(() => window.sawTick)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath("tour-all-set.png") });
      await stop(page, "All set 🎉").getByRole("button", { name: "Done" }).click();
      await expect(stop(page, "All set 🎉")).toBeHidden();
      await expect(fab(page)).toBeVisible();
    });

    test.describe("on the cover screen", () => {
      test.use({ viewport: { width: 480, height: 1120 } });

      test("the accounts tour waits while you add your first account in its dialog, then moves on by itself", async ({ page }, testInfo) => {
        const state = await answerProgress(page, NEW_BUDGET);
        const sent = await fakeAccountSave(page, state);
        await page.goto("/settings/accounts");
        await openChecklist(page);
        await checklist(page).getByRole("button", { name: "Show me" }).click();
        await stop(page, "Your accounts").getByRole("button", { name: "Next" }).click();
        const yourTurn = stop(page, "Add your first account");
        await expect(yourTurn).toContainText("2 of 3");

        await watchForTick(page);
        await page.getByRole("button", { name: "Add Account" }).click();
        const dialog = page.getByRole("dialog", { name: "Add account" });
        // Above the tour's overlay (a click checks that nothing covers the
        // field), and the popover steps aside
        await dialog.getByLabel("Name").click();
        await expect(yourTurn).toBeHidden();
        await page.keyboard.type("Wallet");
        await dialog.getByLabel("Starting balance").click();
        await page.keyboard.type("250");
        await page.screenshot({ path: testInfo.outputPath("tour-dialog.png") });
        await dialog.getByRole("button", { name: "Save" }).click();
        await expect(dialog).toBeHidden();
        expect(sent).toEqual([expect.objectContaining({ accountName: "Wallet", startingBalance: 250 })]);

        await expect(stop(page, "All set 🎉")).toContainText("3 of 3");
        expect(await page.evaluate(() => window.sawTick)).toBe(true);
        await page.screenshot({ path: testInfo.outputPath("tour-all-set.png") });
      });

      // The engine on its own, with stops made up here (phase 2's tours use
      // the same marks): imported from Vite's dev server, the module the
      // page runs
      test("a dialog's Select opens above the tour, a condition on the page moves it on, and choices decide what follows", async ({ page }) => {
        test.skip(process.env.TEST_FRONTEND === "preview", "imports tour.js from Vite's dev server");
        await answerProgress(page, SET_UP);
        await page.goto("/settings/budget");
        await expect(page.locator('[data-tour="card"]').first()).toBeVisible();
        await page.evaluate(async () => {
          const { startTour } = await import("/src/Components/GettingStarted/tour.js");
          const choose = (label, then) => ({
            label,
            onChoose: ({ tour }) => {
              window.chosen = label;
              tour[then]();
            },
          });
          startTour([
            {
              element: '[data-tour="card"]',
              popover: { title: "Try it", description: "Open an envelope and look at its frequency.", side: "bottom" },
              waitsFor: () => document.body.dataset.tried === "yes",
            },
            {
              element: '[data-tour="card"]',
              popover: { title: "What next?", description: "Pick one.", side: "bottom" },
              choices: [choose("Maybe later", "end"), choose("Show me more", "next")],
            },
          ]);
        });
        const tryIt = stop(page, "Try it");
        await expect(tryIt).toContainText("Your turn");

        // The card's dialog and its Frequency menu are above the overlay:
        // Playwright's clicks fail on an element something else covers
        await highlighted(page).click();
        const dialog = page.getByRole("dialog", { name: "Edit envelope" });
        await expect(dialog).toBeVisible();
        await expect(tryIt).toBeHidden();
        const frequency = dialog.getByRole("combobox", { name: "Frequency" });
        const before = await frequency.textContent();
        await frequency.click();
        const other = page.getByRole("option").filter({ hasNotText: before }).first();
        const picked = await other.textContent();
        await other.click();
        await expect(frequency).toHaveText(picked);
        // Cancel saves nothing; the popover comes back, still waiting
        await dialog.getByRole("button", { name: "Cancel" }).click();
        await expect(dialog).toBeHidden();
        await expect(tryIt).toContainText("Your turn");

        // The condition reads the page: a change there moves the tour on
        await page.evaluate(() => (document.body.dataset.tried = "yes"));
        const choices = stop(page, "What next?");
        await expect(choices).toBeVisible();
        await expect(choices.getByRole("button", { name: /^(Next|Done)$/ })).toHaveCount(0);
        await choices.getByRole("button", { name: "Maybe later" }).click();
        expect(await page.evaluate(() => window.chosen)).toBe("Maybe later");
        await expect(choices).toBeHidden();
        await expect(page.locator(".driver-overlay")).toHaveCount(0);
      });
    });
  });

  // Round 2's set-up tours: each waits while the user does the step. Saves
  // are faked with page.route, and the progress then says the step is done
  test.describe("the set-up tours", () => {
    test.use({ reducedMotion: "reduce" });
    // The popover beside a field, not over it
    const overlaps = (a, b) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    const popoverBox = (page) => page.locator(".driver-popover").boundingBox();

    test("the pay tour waits while you type your pay, and How often stays in view", async ({ page }, testInfo) => {
      const state = await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS });
      const sent = [];
      await page.route("**/api/category", (route) => {
        if (route.request().method() !== "PATCH") return route.fallback();
        sent.push(route.request().postDataJSON());
        state.progress = { ...state.progress, hasPay: true };
        return route.fulfill({ json: {} });
      });
      await page.goto("/settings/budget");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      const yourTurn = stop(page, "Your pay");
      await expect(yourTurn).toContainText("Your turn");
      const frequency = page.locator('[data-tour="frequency"]:visible');
      expect(overlaps(await popoverBox(page), await frequency.boundingBox())).toBe(false);
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath("tour-pay.png") });

      const pay = page.locator('[data-tour="pay"]:visible input');
      await pay.fill("2500");
      // Enter saves it, as leaving the field does
      await pay.press("Enter");
      await expect.poll(() => sent).toEqual([expect.objectContaining({ categoryID: 1, categoryBudget: 2500 })]);
      const howOften = stop(page, "How often");
      await expect(howOften).toContainText("2 of 4");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "frequency");
      expect(overlaps(await popoverBox(page), await frequency.boundingBox())).toBe(false);
      await howOften.getByRole("button", { name: "Next" }).click();
      // The seed's bi-weekly pay has months with three paycheques
      const paydays = stop(page, "Your paydays");
      await expect(paydays).toContainText("extra paycheque");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "paydays");
      await expect(highlighted(page)).toContainText("The third is a bonus");
      await paydays.getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "Monthly Income")).toContainText("worked out from your pay");
      await stop(page, "Monthly Income").getByRole("button", { name: "Done" }).click();
      await expect(checklist(page)).toBeVisible();
    });

    test("the pay tour opens the pay settings where they are folded away", async ({ page }) => {
      await answerProgress(page, SET_UP);
      // All put in, as a budget in use has it
      await page.route("**/api/category", async (route) => {
        if (route.request().method() !== "GET") return route.fallback();
        const response = await route.fetch();
        const rows = await response.json();
        const json = rows.map((row) => (row.categoryID === 1 ? { ...row, payDate: "2022-12-23" } : row));
        return route.fulfill({ response, json });
      });
      await page.goto("/settings/budget");
      const fold = page.getByRole("button", { name: /^Your pay/ }).filter({ visible: true });
      await expect(fold).toHaveAttribute("aria-expanded", "false");
      await expect(fold).toContainText("$2,100.00 · Bi-Weekly");
      await expect(fold).toContainText("Next: Fri, Dec 23");
      await expect(page.locator('[data-tour="pay"]:visible')).toHaveCount(0);

      await optionalFab(page).click();
      await setUpChecklist(page).getByRole("button", { name: /^Setup steps/ }).click();
      await setUpChecklist(page).getByRole("tab", { name: "Set your pay" }).click();
      await expect(stop(page, "Your pay")).toBeVisible();
      await expect(fold).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator('[data-tour="pay"]:visible input')).toHaveValue("2100");
      // It stays open after the tour, until it is folded
      await stop(page, "Your pay").getByRole("button", { name: "Pause tour" }).click();
      await tourButton(page).locator("xpath=preceding-sibling::button").click();
      await tourList(page).getByRole("button", { name: "End tour" }).click();
      await expect(fold).toHaveAttribute("aria-expanded", "true");
      await fold.click();
      await expect(page.locator('[data-tour="pay"]:visible')).toHaveCount(0);
    });

    test("the envelopes tour adds the examples, shows a real Budget cell, waits for yours, then starts blank", async ({ page }, testInfo) => {
      test.slow();
      const state = await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, hasPay: true });
      const STARTER = {
        categoryID: 901,
        categoryName: "🏠 Rent or Mortgage",
        catGroupID: 901,
        categoryBudget: 0,
        categoryBudgetFormula: null,
        categoryHidden: false,
        timeOpID: 2,
      };
      const sent = [];
      // GET category answers the envelopes as saved once, for Start blank
      let answerEnvelopes = false;
      await page.route("**/api/category/starter", (route) => {
        state.progress = { ...state.progress, hasEnvelopes: true };
        return route.fulfill({
          json: { groups: [{ catGroupID: 901, catGroupName: "Housing" }], envelopes: [STARTER] },
        });
      });
      await page.route("**/api/category", (route) => {
        const method = route.request().method();
        if (method === "GET" && answerEnvelopes) {
          answerEnvelopes = false;
          return route.fulfill({ json: [{ ...STARTER, categoryDeleted: 0 }] });
        }
        if (method === "GET") return route.fallback();
        sent.push(`${method} ${JSON.stringify(route.request().postDataJSON())}`);
        // The example's amount stands in for the third of three, and the envelope
        // of the user's own is one more
        if (method === "PATCH") state.progress = { ...state.progress, hasBudgets: true, budgetedEnvelopes: 3 };
        if (method === "POST") state.progress = { ...state.progress, budgetedEnvelopes: 4 };
        return route.fulfill({ json: { insertId: 9100 } });
      });
      await page.route("**/api/category/group", (route) => {
        if (route.request().method() === "GET") return route.fallback();
        sent.push(`${route.request().method()} group ${route.request().postDataJSON().catGroupID}`);
        return route.fulfill({ json: {} });
      });
      await page.goto("/settings/budget");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();

      // The examples come in on a choice, into the open table
      const examples = stop(page, "Envelopes");
      await expect(examples.getByRole("button", { name: /^(Next|Done)$/ })).toHaveCount(0);
      await examples.getByRole("button", { name: "Add examples ✨" }).click();
      await expect(page.getByRole("gridcell", { name: "🏠 Rent or Mortgage" })).toBeVisible();
      // What came in: the whole table, before To Allocate
      const cameIn = stop(page, "Here's what came in");
      await expect(cameIn).toContainText("2 of 8");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "budget-table");
      await cameIn.getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "To Allocate in Budget")).toContainText("3 of 8");
      await stop(page, "To Allocate in Budget").getByRole("button", { name: "Next" }).click();
      // A real envelope's Budget cell, with a formula in the text
      const budget = stop(page, "Budget");
      await expect(budget).toContainText("=INCOME()*0.3");
      await expect(highlighted(page)).toHaveAttribute("data-field", "categoryBudgetFormula");
      await expect(highlighted(page)).toHaveAttribute("role", "gridcell");
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath("tour-budget-cell.png") });
      await budget.getByRole("button", { name: "Next" }).click();

      // Your turn: an amount in an example's Budget cell moves the tour on
      await expect(stop(page, "Give three their amounts")).toContainText("Your turn");
      await page
        .getByRole("row", { name: /Rent or Mortgage/ })
        .locator('[data-field="categoryBudgetFormula"]')
        .click();
      await page.keyboard.type("1400");
      await page.waitForTimeout(500);
      await page.keyboard.press("Enter");
      await expect.poll(() => sent.some((call) => call.startsWith("PATCH") && call.includes("1400"))).toBe(true);

      // Your turn: an envelope with a formula, saved by Enter
      const yourTurn = stop(page, "Make one of your own");
      await expect(yourTurn).toContainText("Your turn");
      await page.getByRole("button", { name: "Add Envelope" }).click();
      // The new row comes with "New Envelope" selected, so typing replaces it
      const editing = page.locator(".MuiDataGrid-row--editing");
      const name = editing.locator('[data-field="categoryName"] input');
      await expect(name).toBeFocused();
      await page.keyboard.type("💰 Savings");
      await expect(name).toHaveValue("💰 Savings");
      // The grid's text editor debounces input (~200ms): pause as a user would
      await page.waitForTimeout(500);
      // Budget's editor (a popup) opens as the cell takes the focus
      await page.keyboard.press("Tab");
      await expect(page.getByRole("dialog", { name: "Budget" }).locator("[contenteditable]")).toBeFocused();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.type("=PAYCHECK()*0.1");
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath("tour-own-envelope.png") });
      await page.keyboard.press("Enter");
      await expect
        .poll(() => sent.find((call) => call.startsWith("POST")))
        .toContain('"categoryBudgetFormula":"=PAYCHECK()*0.1"');
      expect(sent.find((call) => call.startsWith("POST"))).toContain('"categoryName":"💰 Savings"');
      await expect(stop(page, "Watch it move")).toContainText("7 of 8");
      await stop(page, "Watch it move").getByRole("button", { name: "Next" }).click();

      // Start blank takes the untouched example and its empty group out
      const keep = stop(page, "Keep the examples?");
      await expect(keep.getByRole("button", { name: "Keep these examples to fill in" })).toBeVisible();
      await page.mouse.move(0, 0);
      await page.screenshot({ path: testInfo.outputPath("tour-keep-examples.png") });
      answerEnvelopes = true;
      await keep.getByRole("button", { name: "Start blank" }).click();
      await expect
        .poll(() => sent.filter((call) => call.startsWith("DELETE")))
        .toEqual(['DELETE {"id":901,"today":"2022-12-20"}', "DELETE group 901"]);
      await expect(keep).toBeHidden();
      await expect(page.getByRole("gridcell", { name: "🏠 Rent or Mortgage" })).toHaveCount(0);
      await expect(checklist(page)).toBeVisible();
    });

    test("the Got Paid tour says what's in Available to Budget and waits for Got Paid", async ({ page }) => {
      await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, ...WITH_ENVELOPES, hasPay: true });
      await page.goto("/envelope-transfer");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      await stop(page, "Envelope Transfer").getByRole("button", { name: "Next" }).click();
      const yourTurn = stop(page, "Got Paid");
      await expect(yourTurn).toContainText(/Available to Budget \(\$[\d,]+\.\d\d right now\)/);
      await expect(yourTurn).toContainText("Your turn");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "got-paid");
      await yourTurn.getByRole("button", { name: "Skip this bit" }).click();
      await expect(stop(page, "Envelopes filled 🎉")).toContainText("3 of 4");
      await stop(page, "Envelopes filled 🎉").getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "What's left over")).toContainText(/stays in Available to Budget \(\$[\d,]+\.\d\d\)/);
      await stop(page, "What's left over").getByRole("button", { name: "Done" }).click();
      await expect(checklist(page)).toBeVisible();
    });

    test("the Got Paid tour with nothing to move says so and has Next", async ({ page }) => {
      await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, ...WITH_ENVELOPES, budgetedEnvelopes: 3, hasPay: true });
      await page.route("**/api/envelope-transfer/autoTransfer*", (route) => route.fulfill({ json: [] }));
      await page.goto("/envelope-transfer");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      await stop(page, "Envelope Transfer").getByRole("button", { name: "Next" }).click();
      const gotPaid = stop(page, "Got Paid");
      await expect(gotPaid).toContainText("nothing to move right now");
      await expect(gotPaid).toContainText("Done ✓");
      await expect(gotPaid.getByRole("button", { name: "Skip this bit" })).toBeHidden();
      await gotPaid.getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "Envelopes filled 🎉")).toContainText("3 of 4");
    });

    test("the Got Paid tour before any envelope has an amount leads to the envelopes tour", async ({ page }) => {
      await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, hasPay: true, hasEnvelopes: true, budgetedEnvelopes: 0 });
      await page.goto("/envelope-transfer");
      await openChecklist(page);
      await checklist(page).getByRole("tab", { name: "Fill your envelopes" }).click();
      await stop(page, "Envelope Transfer").getByRole("button", { name: "Next" }).click();
      const amounts = stop(page, "Amounts first");
      await expect(amounts).toContainText("2 of 2");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "got-paid");
      await amounts.getByRole("button", { name: "Give them amounts" }).click();
      // The envelopes tour, from the way to its page
      await expect(stop(page, "Settings")).toContainText("Your turn");
      await expect(stop(page, "Settings")).toContainText("1 of 7");
    });

    test("the transactions tour waits for your first transaction", async ({ page }) => {
      await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, ...WITH_ENVELOPES, hasPay: true, hasGotPaid: true });
      await page.goto("/transactions");
      await openChecklist(page);
      await checklist(page).getByRole("button", { name: "Show me" }).click();
      // The e2e backend has the assistant on, so it comes first
      await expect(stop(page, "The assistant")).toContainText("photo or file");
      await stop(page, "The assistant").getByRole("button", { name: "Next" }).click();
      await stop(page, "Transactions").getByRole("button", { name: "Next" }).click();
      const yourTurn = stop(page, "Add your first transaction");
      await expect(yourTurn).toContainText("type 54.20 in Amount: it counts as spent");
      await expect(yourTurn).toContainText("Your turn");
      await yourTurn.getByRole("button", { name: "Skip this bit" }).click();
      await expect(stop(page, "That's one 🎉")).toContainText("4 of 4");
    });
  });

  test("Add starter envelopes adds them as one undo step and opens Budget Config", async ({ page }) => {
    const state = await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, hasPay: true });
    await page.route("**/api/category/starter", (route) => {
      state.progress = { ...NEW_BUDGET, ...WITH_ACCOUNTS, hasPay: true, hasEnvelopes: true };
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
    await page.goto("/");
    await openChecklist(page);
    await checklist(page).getByRole("button", { name: "Add starter envelopes" }).click();

    await expect(page).toHaveURL(/\/settings\/budget$/);
    // $0 envelopes start the step; it's done once three have an amount
    await expect(page.getByRole("alert").filter({ hasText: /Added the starter envelopes at \$0/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Budget Config" })).toBeVisible();
    await expect(fab(page)).toHaveAccessibleName("Getting started, 2 of 5 done");
    await expect(checklist(page).getByText(/Give your envelopes their amounts in the Budget column/)).toBeVisible();
    await expect(checklist(page).getByRole("button", { name: "Add starter envelopes" })).toHaveCount(0);
    await expect(await undoTooltip(page)).toHaveText("Undo add starter envelopes");
  });

  test("Set up with the assistant opens the panel, which offers Set up my budget", async ({ page }) => {
    await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, hasPay: true });
    // A budget with no envelopes of its own, as GET /api/assistant reports it
    await page.route("**/api/assistant", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), budgetEmpty: true } });
    });
    await page.goto("/");
    await openChecklist(page);
    await checklist(page).getByRole("button", { name: "Set up with the assistant" }).click();
    const panel = page.getByRole("complementary", { name: "Assistant" });
    await expect(panel).toBeVisible();
    // The checklist closes, and its button moves left of the drawer
    await expect(checklist(page)).toBeHidden();
    await expect(panel.getByRole("button", { name: "Set up my budget" })).toBeVisible();
    await expect(async () => {
      const button = await fab(page).boundingBox();
      const drawer = await panel.boundingBox();
      expect(button.x + button.width).toBeLessThanOrEqual(drawer.x);
    }).toPass();
  });

  test("Hide this asks first, hides the button for the user, and Settings brings it back", async ({ page }) => {
    const state = await answerProgress(page, NEW_BUDGET);
    await page.goto("/");
    await openChecklist(page);
    await checklist(page).getByRole("button", { name: "Hide this" }).click();
    await expect(checklist(page)).toContainText("You can bring it back in Settings › Display and updates");
    await checklist(page).getByRole("button", { name: "Keep it" }).click();
    await expect(checklist(page).getByRole("button", { name: "Hide this" })).toBeVisible();
    await checklist(page).getByRole("button", { name: "Hide this" }).click();
    await checklist(page).getByRole("button", { name: "Hide it" }).click();
    await expect(checklist(page)).toBeHidden();
    await expect(fab(page)).toHaveCount(0);
    expect(state.user.patches.at(-1)).toEqual({ userGettingStartedHidden: true });
    await page.reload();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(fab(page)).toHaveCount(0);

    await page.goto("/settings/display");
    const section = page.getByRole("region", { name: "Getting started checklist" });
    await expect(section).toContainText("Hidden for you, on every device.");
    await section.getByRole("button", { name: "Show it again" }).click();
    await expect(section).toHaveCount(0);
    await expect(fab(page)).toBeVisible();
    expect(state.user.patches.at(-1)).toEqual({ userGettingStartedHidden: false });
  });

  test("a device that hid it before v2.33.1 hides it for the user", async ({ page }) => {
    const state = await answerProgress(page, NEW_BUDGET);
    await page.goto("/");
    await expect(fab(page)).toBeVisible();
    await page.evaluate(() => {
      localStorage.setItem("gettingStarted:opened", "true");
      localStorage.setItem("gettingStarted:hidden", "true");
    });
    state.user.patches.length = 0;
    state.user.flags.userGettingStartedOpened = false;
    await page.reload();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    // Hidden at once, then saved for the user and gone from the device
    await expect(fab(page)).toHaveCount(0);
    await expect.poll(() => state.user.patches).toContainEqual({
      userGettingStartedOpened: true,
      userGettingStartedHidden: true,
    });
    expect(await page.evaluate(() => localStorage.getItem("gettingStarted:hidden"))).toBeNull();
    await page.reload();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(fab(page)).toHaveCount(0);
  });

  test("finishing the last setup step opens You're set up, with the optional steps", async ({ page }) => {
    const state = await answerProgress(page, { ...SET_UP, hasGotPaid: false });
    await page.goto("/");
    await openChecklist(page);
    await expect(checklist(page)).toContainText("4 of 5 done");
    await checklist(page).getByRole("button", { name: "Close getting started" }).click();
    await expect(checklist(page)).toBeHidden();

    // Got Paid made elsewhere: a link to the open page reads the loaders
    // again, as the page does after a save
    state.progress = SET_UP;
    await page.getByRole("link", { name: "Dashboard", exact: true }).first().click();
    await expect(setUpChecklist(page)).toBeVisible();
    await expect(setUpChecklist(page)).toContainText("Your money is in its envelopes.");
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 0 of 6 done");
    await expect(optionalFab(page)).toContainText("Optional steps · 0 of 6");
    // The setup steps are folded away; every optional step has a title that starts
    // its tour and a checkbox to cross it off, and only the open one (the
    // first) has its buttons. No Skip: the circles do that
    await expect(setUpChecklist(page).getByText("Add your first account")).toHaveCount(0);
    await expect(setUpChecklist(page).getByRole("link")).toHaveCount(0);
    await expect(setUpChecklist(page).getByRole("tab")).toHaveCount(6);
    await expect(setUpChecklist(page).getByRole("checkbox")).toHaveCount(6);
    await expect(setUpChecklist(page).getByRole("button", { name: "Show me" })).toHaveCount(1);
    await expect(setUpChecklist(page).getByRole("button", { name: /^Skip /})).toHaveCount(0);
    await expect(setUpChecklist(page).getByRole("checkbox", { name: "Cross off Make it yours" })).not.toBeChecked();
    // Setup steps opens the five again, each a title that starts its tour, for a refresher
    const setupSteps = setUpChecklist(page).getByRole("button", { name: "Setup steps ✓ 5 of 5" });
    await expect(setupSteps).toHaveAttribute("aria-expanded", "false");
    await setupSteps.click();
    await expect(setupSteps).toHaveAttribute("aria-expanded", "true");
    await expect(setUpChecklist(page).getByRole("tab")).toHaveCount(11);
    await expect(setUpChecklist(page).getByRole("tab", { name: "Add your first account" })).toBeVisible();
    await setupSteps.click();
    await expect(setUpChecklist(page).getByRole("tab")).toHaveCount(6);
    await setUpChecklist(page).getByRole("button", { name: "Done for now" }).click();
    await expect(setUpChecklist(page)).toBeHidden();
    await expect(optionalFab(page)).toBeVisible();
  });

  test.describe("the welcome", () => {
    const welcome = (page) => page.getByRole("dialog", { name: /^Welcome to Open Envelopes/ });
    const NOT_WELCOMED = { userWelcomed: false };

    test("greets a user once, before the checklist; I get it opens the checklist", async ({ page }) => {
      const state = await answerProgress(page, NEW_BUDGET, NOT_WELCOMED);
      await page.goto("/");
      await expect(welcome(page)).toBeVisible();
      // The checklist doesn't open by itself under it
      await expect(checklist(page)).toBeHidden();
      await expect(welcome(page).getByRole("button")).toHaveText([
        "Show me around",
        "I get it, help me set up",
        "Nah, I've got this",
      ]);
      // There is no closing it without answering
      await page.keyboard.press("Escape");
      await expect(welcome(page)).toBeVisible();

      await welcome(page).getByRole("button", { name: "I get it, help me set up" }).click();
      await expect(welcome(page)).toBeHidden();
      await expect(checklist(page)).toBeVisible();
      await expect(fab(page)).toHaveAttribute("aria-expanded", "true");
      await expect.poll(() => state.user.patches).toEqual([{ userWelcomed: true }]);
      // Once per user: after a reload only the button shows
      await page.reload();
      await expect(fab(page)).toBeVisible();
      await expect(welcome(page)).toBeHidden();
      await expect(checklist(page)).toBeHidden();
    });

    test("Show me around walks around the sample budget, and ends on Leave", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const state = await answerProgress(page, NEW_BUDGET, NOT_WELCOMED);
      await page.goto("/");
      await welcome(page).getByRole("button", { name: "Show me around" }).click();
      await expect.poll(() => state.user.patches).toEqual([{ userWelcomed: true }]);

      // The page reloads into the sample, and the walk starts there
      const banner = page.locator('[data-tour="sample-banner"]');
      await expect(banner).toBeVisible(RELOADED);
      const first = stop(page, "A look around 👀");
      await expect(first).toContainText("1 of 12");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "sample-banner");
      await first.getByRole("button", { name: "Next" }).click();
      // The page as a whole first, then the sample's first envelope
      await expect(highlighted(page)).toHaveAttribute("data-tour", "dashboard-table");
      await stop(page, "Your envelopes").getByRole("button", { name: "Next" }).click();
      await expect(highlighted(page)).toHaveAttribute("role", "row");
      await expect(highlighted(page)).toContainText("Rent");
      await stop(page, "Every envelope").getByRole("button", { name: "Next" }).click();
      // The end of the Dashboard: a breather, and the tour's button offers the next page
      await stop(page, "Have a look around").getByRole("button", { name: "Look around" }).click();
      await expect(tourButton(page)).toHaveText("Next: Transactions");
      await tourButton(page).click();
      // Where every page is, said this once
      await expect(stop(page, "Transactions")).toContainText("Every page is in the menu on the left.");
      await followLink(page, "Transactions");
      await expect(page).toHaveURL(/\/transactions$/);
      await stop(page, "Every dollar in and out").getByRole("button", { name: "Next" }).click();
      // Straight on, from the breather itself
      await expect(tourButton(page)).toHaveText("Next: Envelope Transfer");
      await stop(page, "Have a look around").getByRole("button", { name: "Continue" }).click();
      await expect(stop(page, "Envelope Transfer")).toHaveText(/Choose Envelope Transfer\./);
      await expect(stop(page, "Envelope Transfer")).not.toContainText("Every page");
      await followLink(page, "Envelope Transfer");
      await expect(page).toHaveURL(/\/envelope-transfer$/);
      await expect(highlighted(page)).toHaveAttribute("data-tour", "envelope-transfer-table");
      await stop(page, "Envelope Transfer").getByRole("button", { name: "Next" }).click();
      // Got Paid is the user's to choose; the new rows move the tour on
      const payday = stop(page, "Payday 💸");
      await expect(payday).toContainText("Your turn");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "got-paid");
      await highlighted(page).click();
      const filled = stop(page, "Envelopes filled");
      await expect(filled).toBeVisible();
      await expect(highlighted(page)).toHaveAttribute("data-tour", "envelope-transfer-table");
      await filled.getByRole("button", { name: "Next" }).click();
      const last = stop(page, "That's the tour!");
      await expect(last).toContainText("12 of 12");
      await expect(last).toContainText("Leave (at the top)");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "sample-banner");
      await last.getByRole("button", { name: "I'm done" }).click();
      await expect(last).toBeHidden();

      // Leave: your own budget, with the checklist open
      await banner.getByRole("button", { name: "Leave" }).click();
      await expect(fab(page)).toBeVisible(RELOADED);
      await expect(banner).toHaveCount(0);
      await expect(welcome(page)).toBeHidden();
      await expect(checklist(page)).toBeVisible();
      await expect(fab(page)).toHaveAttribute("aria-expanded", "true");
      // Only once: a reload has it closed
      await page.reload();
      await expect(fab(page)).toBeVisible(RELOADED);
      await expect(checklist(page)).toHaveCount(0);
    });

    test("Nah hides the checklist, says where it comes back, and Settings brings it back", async ({ page }) => {
      const state = await answerProgress(page, NEW_BUDGET, NOT_WELCOMED);
      await page.goto("/");
      await welcome(page).getByRole("button", { name: "Nah, I've got this" }).click();
      await expect(welcome(page)).toBeHidden();
      await expect(checklist(page)).toBeHidden();
      await expect(fab(page)).toHaveCount(0);
      await expect(page.getByRole("alert").filter({ hasText: "Settings › Display and updates" })).toBeVisible();
      await expect.poll(() => state.user.patches).toEqual([{ userWelcomed: true, userGettingStartedHidden: true }]);

      await page.goto("/settings/display");
      await page.getByRole("region", { name: "Getting started checklist" }).getByRole("button", { name: "Show it again" }).click();
      await expect(fab(page)).toBeVisible();
      await expect(welcome(page)).toBeHidden();
    });

    test("someone invited into a budget that's already set up gets only Show me around and Nah", async ({ page }) => {
      await answerProgress(page, SET_UP, NOT_WELCOMED);
      await page.goto("/");
      await expect(welcome(page)).toBeVisible();
      await expect(welcome(page).getByRole("button")).toHaveText(["Show me around", "Nah, I've got this"]);
      await welcome(page).getByRole("button", { name: "Show me around" }).click();
      await expect(stop(page, "A look around 👀")).toBeVisible(RELOADED);
    });

    test("a hidden checklist, or one with nothing left, isn't greeted", async ({ page }) => {
      await answerProgress(page, NEW_BUDGET, { userWelcomed: false, userGettingStartedHidden: true });
      await page.goto("/");
      await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
      await expect(welcome(page)).toHaveCount(0);
    });
  });

  // The tour's button and its list (TourPanel.jsx; tour.js pauses, resumes
  // and jumps), on the look around the sample budget: three pages, nothing
  // saved. Started as the welcome leaves it for the page load
  test.describe("the tour's button", () => {
    test.use({ reducedMotion: "reduce" });
    const startAround = async (page) => {
      await enterSampleBudget(page);
      await page.addInitScript(() => {
        if (sessionStorage.getItem("aroundTest")) return;
        sessionStorage.setItem("aroundTest", "1");
        sessionStorage.setItem("tourAfterReload", "around");
      });
      await page.goto("/");
      await expect(stop(page, "A look around 👀")).toBeVisible(RELOADED);
    };
    const part = (page, name) => tourList(page).getByRole("button", { name: new RegExp(`${name}$`) });

    test("Back from a page's first stop goes to the page before, at its last stop", async ({ page }) => {
      await startAround(page);
      await stop(page, "A look around 👀").getByRole("button", { name: "Next" }).click();
      await stop(page, "Your envelopes").getByRole("button", { name: "Next" }).click();
      await stop(page, "Every envelope").getByRole("button", { name: "Next" }).click();
      // At the breather the button goes straight on
      await expect(highlighted(page)).toHaveAttribute("data-tour", "tour-button");
      await tourButton(page).click();
      await followLink(page, "Transactions");
      await expect(page).toHaveURL(/\/transactions$/);
      await stop(page, "Every dollar in and out").getByRole("button", { name: "Back" }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(stop(page, "Every envelope")).toBeVisible();
      await expect(highlighted(page)).toHaveAttribute("role", "row");
    });

    test("the x pauses the tour, and its button resumes it at the same stop, back on its page", async ({ page }) => {
      await startAround(page);
      await stop(page, "A look around 👀").getByRole("button", { name: "Next" }).click();
      await stop(page, "Your envelopes").getByRole("button", { name: "Next" }).click();
      await stop(page, "Every envelope").getByRole("button", { name: "Pause tour" }).click();
      await expect(page.locator(".driver-popover")).toHaveCount(0);
      await expect(page.locator(".driver-overlay")).toHaveCount(0);
      await expect(tourButton(page)).toHaveText("Resume tour");
      // Paused, the page is the user's: they wander off
      await page.getByRole("link", { name: "Transactions" }).first().click();
      await expect(page).toHaveURL(/\/transactions$/);
      await tourButton(page).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(stop(page, "Every envelope")).toContainText("3 of 12");
      await expect(tourButton(page)).toHaveText("Tour · 3 of 12");
    });

    test("the envelopes' stop doesn't scroll to the middle of a table taller than the window", async ({ page }) => {
      // The Fold's inner screen: the accounts are above the table
      await page.setViewportSize({ width: 875, height: 971 });
      await startAround(page);
      await stop(page, "A look around 👀").getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "Your envelopes")).toBeVisible();
      await expect(highlighted(page)).toHaveAttribute("data-tour", "dashboard-table");
      expect((await highlighted(page).boundingBox()).height).toBeGreaterThan(971);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

    test("a menu that slides in slowly doesn't leave the popover over its link", async ({ page }) => {
      await page.setViewportSize({ width: 480, height: 1120 });
      await startAround(page);
      await page.addStyleTag({ content: ".MuiDrawer-paper { transition-duration: 1500ms !important; }" });
      await tourButton(page).click();
      await part(page, "Transactions").click();
      await stop(page, "Every dollar in and out").getByRole("button", { name: "Next" }).click();
      await stop(page, "Have a look around").getByRole("button", { name: "Continue" }).click();
      await stop(page, "The menu").waitFor();
      await highlighted(page).click();
      const popover = stop(page, "Envelope Transfer");
      await expect(popover).toBeVisible();
      const covered = async () => {
        const [link, box] = [await highlighted(page).boundingBox(), await popover.boundingBox()];
        return (
          box.x < link.x + link.width &&
          link.x < box.x + box.width &&
          box.y < link.y + link.height &&
          link.y < box.y + box.height
        );
      };
      // Stands still at the window's edge, then the popover is beside it
      await expect.poll(async () => (await highlighted(page).boundingBox()).x).toBe(0);
      await expect.poll(covered).toBe(false);
    });

    test("Next skips the way to a page the user already went to", async ({ page }) => {
      await startAround(page);
      await tourButton(page).click();
      await part(page, "Transactions").click();
      await stop(page, "Every dollar in and out").getByRole("button", { name: "Next" }).click();
      await stop(page, "Have a look around").getByRole("button", { name: "Look around" }).click();
      await page.getByRole("link", { name: "Envelope Transfer" }).first().click();
      await expect(page).toHaveURL(/\/envelope-transfer$/);
      await expect(tourButton(page)).toHaveText("Next: Envelope Transfer");
      await tourButton(page).click();
      await expect(highlighted(page)).toHaveAttribute("data-tour", "envelope-transfer-table");
    });

    test("Show me more goes on to Account Reports, Net Worth, the Portfolio and the assistant", async ({ page }) => {
      test.slow();
      // The user's own budget has the assistant (as entering the sample notes)
      await page.addInitScript(() => sessionStorage.setItem("sampleOwnAssistant", "1"));
      await startAround(page);
      await tourButton(page).click();
      await part(page, "Envelope Transfer").click();
      await stop(page, "Envelope Transfer").getByRole("button", { name: "Next" }).click();
      await stop(page, "Payday 💸").getByRole("button", { name: "Skip this bit" }).click();
      await stop(page, "Envelopes filled").getByRole("button", { name: "Next" }).click();
      await stop(page, "That's the tour!").getByRole("button", { name: "Show me more" }).click();
      const next = (title) => stop(page, title).getByRole("button", { name: "Next" }).click();
      const carryOn = () => stop(page, "Have a look around").getByRole("button", { name: "Continue" }).click();
      await followLink(page, "Account Reports");
      await expect(page).toHaveURL(/\/reports\/account$/);
      await next("Money in and out");
      await next("Balances");
      await carryOn();
      await followLink(page, "Net Worth");
      await next("Net worth");
      await next("Month by month");
      await carryOn();
      await followLink(page, "Portfolio");
      await next("Your investments");
      await next("Its value over time");
      await next("Holdings and activity");
      await carryOn();
      await expect(stop(page, "Meet the assistant ✨")).toContainText("Your own budget has an assistant");
      await next("Meet the assistant ✨");
      await stop(page, "Now you've seen it all 🎉").getByRole("button", { name: "Done" }).click();
      await expect(page.locator(".driver-popover")).toHaveCount(0);
      await expect(page.locator('[data-tour="sample-banner"]')).toBeVisible();
    });

    test("the list shows the tour's pages, ticks the ones seen, and jumps to one", async ({ page }) => {
      await startAround(page);
      await expect(tourButton(page)).toHaveText("Tour · 1 of 12");
      await tourButton(page).click();
      await expect(tourList(page).getByRole("list", { name: "Parts of the tour" }).getByRole("button")).toHaveText([
        "Dashboard",
        "Transactions",
        "Envelope Transfer",
      ]);
      await expect(part(page, "Dashboard")).toHaveAttribute("aria-current", "step");
      await part(page, "Envelope Transfer").click();
      await expect(tourList(page)).toBeHidden();
      // Its own first stop, past the way there
      await expect(page).toHaveURL(/\/envelope-transfer$/);
      await expect(highlighted(page)).toHaveAttribute("data-tour", "envelope-transfer-table");
      await expect(tourButton(page)).toHaveText("Tour · 9 of 12");

      await tourButton(page).click();
      await expect(part(page, "Envelope Transfer")).toHaveAttribute("aria-current", "step");
      await expect(tourList(page).getByRole("img", { name: "Seen" })).toHaveCount(0);
      await part(page, "Dashboard").click();
      await expect(page).toHaveURL(/\/$/);
      await stop(page, "A look around 👀").getByRole("button", { name: "Next" }).click();
      await stop(page, "Your envelopes").getByRole("button", { name: "Next" }).click();
      await expect(stop(page, "Every envelope")).toBeVisible();
      // The Dashboard's last stop was seen: ticked
      await tourButton(page).click();
      await expect(part(page, "Dashboard")).toHaveAccessibleName("Seen Dashboard");
      await tourList(page).getByRole("button", { name: "End tour" }).click();
      await expect(tourButton(page)).toHaveCount(0);
      await expect(page.locator(".driver-popover")).toHaveCount(0);
    });
  });

  test.describe("crossing off the optional steps", () => {
    const box = (page, title) => setUpChecklist(page).getByRole("checkbox", { name: `Cross off ${title}` });
    // The last one: a tooltip that was just left fades out beside the new one
    const tooltip = (page) => page.getByRole("tooltip").last();
    const titleOf = (page, title) =>
      setUpChecklist(page).getByRole("tab", { name: title }).getByText(title, { exact: true });
    const lineOf = (locator) =>
      locator.evaluate((element) => {
        const style = getComputedStyle(element);
        return { size: style.backgroundSize, duration: style.transitionDuration };
      });

    test("a done step's tick is filled and can't be clicked; a crossed-off one comes back with its circle", async ({ page }) => {
      const state = await answerProgress(
        page,
        { ...SET_UP, hasAskedAssistant: true, hasNetWorth: true, skipped: ["invite"] },
        { userThemePanels: "tinted" },
      );
      await page.goto("/");
      await optionalFab(page).click();
      // A chat saved, colours chosen and Net Worth done: ticked and disabled
      for (const title of ["Meet the assistant", "Make it yours", "Track your net worth"]) {
        const done = setUpChecklist(page).getByRole("checkbox", { name: `${title} (done)` });
        await expect(done).toBeChecked();
        await expect(done).toBeDisabled();
      }
      await expect(box(page, "Invite someone")).toBeChecked();
      await expect(box(page, "Install the app")).not.toBeChecked();
      await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 4 of 6 done");
      // The first step neither done nor crossed off is the open one
      await expect(setUpChecklist(page).getByRole("button", { name: "Show me" })).toHaveCount(1);
      await expect(setUpChecklist(page).getByText(/^Add it to your phone's home screen/)).toBeVisible();

      await box(page, "Invite someone").click();
      await expect(box(page, "Invite someone")).not.toBeChecked();
      expect(state.patches).toEqual([{ step: "invite", skipped: false }]);
    });

    test("the circle says what it does on hover and keyboard focus, and Space crosses the step off", async ({ page }) => {
      const state = await answerProgress(page, SET_UP);
      await page.goto("/");
      await optionalFab(page).click();
      await box(page, "Install the app").hover();
      await expect(tooltip(page)).toHaveText("Not interested? Cross it off");
      await page.mouse.move(0, 0);
      // Tab from the Setup steps row reaches the first circle
      await setUpChecklist(page).getByRole("button", { name: "Setup steps ✓ 5 of 5" }).focus();
      await page.keyboard.press("Tab");
      await expect(box(page, "Meet the assistant")).toBeFocused();
      await expect(tooltip(page)).toHaveText("Not interested? Cross it off");
      await page.keyboard.press("Space");
      await expect(box(page, "Meet the assistant")).toBeChecked();
      expect(state.patches).toEqual([{ step: "assistant", skipped: true }]);
      // Nothing is greyed, and Skip is gone
      await expect(setUpChecklist(page).getByRole("button", { name: /^(Skip|Undo skip)/ })).toHaveCount(0);
    });

    test("the title's line is drawn over 0.6 s, only when it changes, and not at all with reduced motion", async ({ page }) => {
      await answerProgress(page, { ...SET_UP, skipped: ["invite"] });
      await page.goto("/");
      await optionalFab(page).click();
      // Already crossed off: the line is there from the start
      expect(await lineOf(titleOf(page, "Invite someone"))).toMatchObject({ size: "100% 1px", duration: "0.6s" });
      expect(await lineOf(titleOf(page, "Install the app"))).toMatchObject({ size: "0% 1px", duration: "0.6s" });
      // A step crossed off while open gets the line: the size changes, so it is drawn by the transition
      await box(page, "Install the app").click();
      await expect.poll(async () => (await lineOf(titleOf(page, "Install the app"))).size).toBe("100% 1px");
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect((await lineOf(titleOf(page, "Install the app"))).duration).toBe("0s");
    });

    test("the title still starts the tour of a crossed-off step", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await answerProgress(page, { ...SET_UP, skipped: ["install"] });
      await page.goto("/");
      await optionalFab(page).click();
      await setUpChecklist(page).getByRole("tab", { name: "Install the app" }).click();
      await expect(stop(page, "Install the app")).toBeVisible();
    });
  });

  test.describe("transactions, the fifth setup step", () => {
    test("comes after Got Paid, and the checklist moves on to the optional steps once it is done", async ({ page }) => {
      const state = await answerProgress(page, { ...SET_UP, hasTransactions: false });
      await page.goto("/");
      await expect(fab(page)).toHaveAccessibleName("Getting started, 4 of 5 done");
      await expect(fab(page)).toContainText("Getting started · 4 of 5");
      await openChecklist(page);
      // The last step is the open one
      await expect(checklist(page).getByRole("tab").last()).toHaveText(/Add your first transaction$/);
      await expect(checklist(page).getByText("Record something you spent")).toBeVisible();
      await expect(checklist(page).getByRole("button", { name: "Import with the assistant" })).toBeVisible();
      // Done: the setup is finished, and the optional steps come up
      state.progress = SET_UP;
      await page.getByRole("link", { name: "Dashboard", exact: true }).first().click();
      await expect(setUpChecklist(page)).toBeVisible();
      await expect(setUpChecklist(page).getByText("Add your first transaction")).toHaveCount(0);
    });
  });

  test.describe("after a tour", () => {
    test("the checklist opens again with the next step open", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS });
      await page.goto("/");
      await openChecklist(page);
      await checklist(page).getByRole("tab", { name: "Add your first account" }).click();
      await expect(checklist(page)).toBeHidden();
      await expect(stop(page, "Settings")).toBeVisible();
      // Escape pauses the tour; ending it brings the checklist back
      await page.keyboard.press("Escape");
      await expect(stop(page, "Settings")).toBeHidden();
      await expect(checklist(page)).toBeHidden();
      await page.getByRole("button", { name: "The tour's list" }).click();
      await tourList(page).getByRole("button", { name: "End tour" }).click();
      await expect(checklist(page)).toBeVisible();
      // The accounts step is done, so the pay step is the open one
      await expect(checklist(page).getByText(/^Your average paycheque/)).toBeVisible();
      await expect(checklist(page).getByRole("button", { name: "Show me" })).toHaveCount(1);
    });
  });

  test.describe("the colours tour", () => {
    // Needs the colours section's `data-tour="colours"`, which the colours
    // piece adds: it passes once the two are merged
    test("Make it yours goes to Display and updates and stops on the colours", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await answerProgress(page, SET_UP);
      await page.goto("/");
      await optionalFab(page).click();
      await setUpChecklist(page).getByRole("tab", { name: "Make it yours" }).click();
      await expect(stop(page, "Settings")).toContainText("1 of 3");
      await followLink(page, "Settings");
      await expect(page).toHaveURL(/\/settings$/);
      await followLink(page, "Display and updates");
      await expect(page).toHaveURL(/\/settings\/display$/);
      await expect(stop(page, "Make it yours 🎨")).toContainText("3 of 3");
      await expect(highlighted(page)).toHaveAttribute("data-tour", "colours");
    });

    test("picking a colour ticks Make it yours", async ({ page }) => {
      const state = await answerProgress(page, SET_UP);
      // The save is faked (this project is read-only): the user row then
      // answers the colour, as the real PATCH would make it
      await page.route("**/api/user/theme", (route) => {
        state.user.flags = { ...state.user.flags, ...route.request().postDataJSON() };
        return route.fulfill({ json: {} });
      });
      await page.goto("/settings/display");
      await optionalFab(page).click();
      const list = setUpChecklist(page);
      await expect(list.getByRole("checkbox", { name: "Cross off Make it yours" })).not.toBeChecked();
      await page.getByRole("button", { name: "Teal" }).click();
      // Done, it is ticked and can't be unticked
      await expect(list.getByRole("checkbox", { name: "Make it yours (done)" })).toBeChecked();
      await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 1 of 6 done");
    });
  });

  test("a set-up budget only gets the button; crossing off and bringing back are saved, and crossing off every step removes it", async ({
    page,
  }) => {
    const state = await answerProgress(page, SET_UP);
    await page.goto("/");
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 0 of 6 done");
    // Already set up when the page loaded: no pop-up, even on a new device
    await expect(setUpChecklist(page)).toBeHidden();
    await optionalFab(page).click();
    const list = setUpChecklist(page);
    const box = (title) => list.getByRole("checkbox", { name: `Cross off ${title}` });

    await box("Make it yours").click();
    await expect(box("Make it yours")).toBeChecked();
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 1 of 6 done");
    // Ticking it again brings it back; its title still starts its tour
    await box("Make it yours").click();
    await expect(box("Make it yours")).not.toBeChecked();
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 0 of 6 done");
    expect(state.patches).toEqual([
      { step: "theme", skipped: true },
      { step: "theme", skipped: false },
    ]);

    for (const [index, title] of [
      "Meet the assistant",
      "Make it yours",
      "Install the app",
      "Track your net worth",
      "Track your investments",
      "Invite someone",
    ].entries()) {
      await box(title).click();
      await expect(box(title)).toBeChecked();
      await expect(optionalFab(page)).toHaveAccessibleName(`Optional steps, ${index + 1} of 6 done`);
    }
    expect(state.patches.slice(2)).toEqual(NEXT_STEP_IDS.map((step) => ({ step, skipped: true })));
    // Open, it stays until closed; then the button goes
    await expect(list.getByRole("button", { name: "Show me" })).toHaveCount(0);
    await list.getByRole("button", { name: "Done for now" }).click();
    await expect(list).toBeHidden();
    await expect(optionalFab(page)).toHaveCount(0);
  });

  test("Show it again in Settings brings the skipped steps back for the household", async ({ page }) => {
    const state = await answerProgress(page, { ...SET_UP, skipped: NEXT_STEP_IDS });
    await page.goto("/settings/display");
    await expect(page.getByRole("heading", { name: "Display and updates" })).toBeVisible();
    await expect(optionalFab(page)).toHaveCount(0);
    const section = page.getByRole("region", { name: "Getting started checklist" });
    await expect(section).toContainText("Every optional step is done or skipped.");
    await section.getByRole("button", { name: "Show it again" }).click();
    // It asks first: the skips are the household's
    await expect(section).toContainText("Skipped steps come back for everyone in the household.");
    await section.getByRole("button", { name: "Cancel" }).click();
    expect(state.patches).toEqual([]);
    await section.getByRole("button", { name: "Show it again" }).click();
    await section.getByRole("button", { name: "Bring them back" }).click();
    await expect(section).toHaveCount(0);
    expect(state.patches).toEqual([{ skipped: [] }]);
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 0 of 6 done");
  });

  test("the install step offers Install only when the browser offers its prompt", async ({ page }) => {
    const state = await answerProgress(page, {
      ...SET_UP,
      skipped: ["theme"],
      hasAskedAssistant: true,
      hasNetWorth: true,
      hasPortfolio: true,
      hasHousehold: true,
    });
    let installed = false;
    await page.route("**/api/setup-progress/installed", (route) => {
      installed = true;
      state.progress = { ...state.progress, appInstalled: true };
      return route.fulfill({ json: { appInstalled: true } });
    });
    await page.goto("/");
    await optionalFab(page).click();
    const list = setUpChecklist(page);
    await expect(list).toContainText('Look for "Install app" or "Add to Home screen" in your browser\'s menu.');
    await expect(list.getByRole("button", { name: "Install", exact: true })).toHaveCount(0);

    // What Chromium sends when the app can be installed (installPrompt.js keeps it)
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true });
      event.prompt = async () => {
        window.installPrompted = true;
      };
      event.userChoice = Promise.resolve({ outcome: "accepted", platform: "web" });
      window.dispatchEvent(event);
    });
    await expect(list.getByRole("button", { name: "Install", exact: true })).toBeVisible();
    await expect(list).not.toContainText("Look for");
    await list.getByRole("button", { name: "Install", exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.installPrompted)).toBe(true);
    await expect.poll(() => installed).toBe(true);
    // Every step done: the checklist stays open until closed, without Skip
    await expect(optionalFab(page)).toHaveAccessibleName("Optional steps, 6 of 6 done");
    await expect(list.getByRole("button", { name: "Install", exact: true })).toHaveCount(0);
    await expect(list.getByRole("button", { name: /^Skip /})).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 480, height: 1120 } });

    test("moving to another page closes the checklist; the button opens it again", async ({ page }) => {
      await answerProgress(page, { ...NEW_BUDGET, ...WITH_ACCOUNTS, ...WITH_ENVELOPES });
      await page.goto("/");
      await openChecklist(page);
      await expect(checklist(page)).toContainText("2 of 5 done");
      // No step links to a page; the done ones are buttons for their tours too
      await expect(checklist(page).getByRole("link")).toHaveCount(0);
      await expect(checklist(page).getByRole("tab", { name: "Add your first account" })).toBeVisible();
      await page.getByRole("button", { name: "toggle sidebar" }).click();
      await page.getByRole("link", { name: "Transactions" }).first().click();
      await expect(page).toHaveURL(/\/transactions$/);
      await expect(checklist(page)).toBeHidden();
      await fab(page).click();
      await expect(checklist(page)).toBeVisible();
    });
  });
});
