// Read-only checks for every page against the seed data in fixtures/seed.sql.
// Each page test asserts hand-checked key values, then compares:
// - an ARIA snapshot of the main content (every grid value, label and control)
// - a full-page screenshot (layout and styling)
// Refresh both after an intentional UI change with `yarn test:update`.
const { test, expect } = require("../support/test");

const row = (page, name) => page.getByRole("row", { name: new RegExp(`^${name}\\b`) });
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

test.describe("dashboard", () => {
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

test("transactions lists every transaction, newest first", async ({ page }) => {
  await page.goto("/transactions");
  await expect(page.getByText(/of 34$/)).toBeVisible();

  const firstRow = firstDataRow(page);
  await expect(firstRow).toContainText("Dec 19, 2022");
  await expect(firstRow).toContainText("-$42.18");
  await expect(firstRow).toContainText("Lakeside Bistro");
  await expect(firstRow).toContainText("Pending card charge");

  await expectSnapshots(page, "transactions");
});

test("envelope transfer lists transfers and the pending auto transfer", async ({ page }) => {
  await page.goto("/envelope-transfer");
  await expect(page.getByText(/of 25$/)).toBeVisible();
  await expect(row(page, "Thu, Dec 01, 2022")).toHaveCount(6);

  // Second paycheque of the month: the other half of each December budget.
  // The tooltip text replaces the button's accessible name.
  await expect(page.getByRole("button").filter({ hasText: "Got Paid" })).toHaveAccessibleName(
    "Requires $1,050.00 in Available to Budget",
  );

  await expectSnapshots(page, "envelope-transfer");
});

test("net worth charts each category and lists entries", async ({ page }) => {
  await page.goto("/networth");
  await expect(page.getByText(/1–13 of 13$/)).toBeVisible();
  await expectChartsRendered(page, 1);
  for (const series of ["Home Asset", "Investments Asset", "Mortgage Debt", "Net"])
    await expect(page.getByRole("main").getByText(series, { exact: true })).toBeVisible();

  const firstRow = firstDataRow(page);
  await expect(firstRow).toContainText("$455,000.00");
  await expect(firstRow).toContainText("Appraisal");

  await expectSnapshots(page, "net-worth");
});

test("account reports chart a year of activity and balances", async ({ page }) => {
  await page.goto("/reports/account");
  await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
  await expectChartsRendered(page, 2);
  await expect(chart(page).first()).toContainText("Jan 2022");
  await expect(chart(page).first()).toContainText("Dec 2022");
  for (const series of ["Chequing Income", "Chequing Expenses", "Net"])
    await expect(page.getByRole("main").getByText(series, { exact: true })).toBeVisible();

  await expectSnapshots(page, "account-reports");
});

test.describe("settings", () => {
  test("budget config lists envelopes by group with paycheque summary", async ({ page }) => {
    await page.goto("/settings");
    await expect(row(page, "Rent")).toContainText("$1,200.00");
    await expect(row(page, "Old Hobby"), "hidden envelopes are still listed").toBeVisible();
    // The Frequency label isn't associated with its select, so it has no
    // accessible name (see KNOWN_ISSUES.md); find it by its value
    await expect(page.getByRole("combobox").filter({ hasText: "Bi-Weekly" })).toBeVisible();
    await expect(page.getByLabel("Avg Paycheque")).toHaveValue("2100");
    // $2,100 × 26 / 12 = $4,550 a month, less $2,100 of monthly budgets
    await expect(page.getByText("$4,550.00")).toBeVisible();
    await expect(page.getByText("$2,450.00")).toBeVisible();

    await expectSnapshots(page, "settings-budget");
  });

  test("accounts lists every account including hidden ones", async ({ page }) => {
    await page.goto("/settings/accounts");
    await expect(page.getByText(/1–4 of 4$/)).toBeVisible();
    await expect(row(page, "Old Credit Card")).toBeVisible();

    await expectSnapshots(page, "settings-accounts");
  });

  test("vendors lists vendors except deleted ones", async ({ page }) => {
    await page.goto("/settings/vendors");
    await expect(page.getByText(/1–3 of 3$/)).toBeVisible();
    await expect(row(page, "FreshMart")).toBeVisible();
    await expect(row(page, "Closed Diner"), "deleted vendor").toHaveCount(0);

    await expectSnapshots(page, "settings-vendors");
  });
});

test.describe(() => {
  // The error page console.errors the 404 route error object; its class name
  // is minified differently per build, so allow any console.error here.
  // Page errors and failed API calls still fail the test.
  test.use({ allowedProblems: /^console\.error: / });

  test("unknown routes show the error page", async ({ page }) => {
    await page.goto("/does-not-exist");
    await expect(page.getByRole("heading", { name: "Oops!" })).toBeVisible();
    await expect(page.getByText("Not Found")).toBeVisible();
    await expect(page).toHaveScreenshot("error-404.png", { fullPage: true });
  });
});
