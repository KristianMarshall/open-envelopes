// The sample budget (eb-frontend/src/SampleBudget/, docs/code/sample-budget.md):
// the real pages on a built-in household, with nothing sent to the server.
// Runs in the read-only "pages" project: the sample never touches the
// database. Every test fails on any request to the server (see
// support/sampleBudget.js), so a page or a call the sample doesn't answer
// shows up here first.
const path = require("path");
const { pathToFileURL } = require("url");
const { test, expect } = require("../support/test");
const { enterSampleBudget, RELOADED } = require("../support/sampleBudget");
const { FRONTEND_DIR, TEST_NOW } = require("../support/config.cjs");

const banner = (page) => page.getByRole("group", { name: "Sample budget. Nothing here is saved." });
const sidebarItem = (page, name) =>
  page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });
const money = (text) => Number(text.match(/-?\$[\d,]+\.\d\d/)[0].replace(/[$,]/g, ""));
const firstDataRow = (page) =>
  page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first();

test.describe("sample budget", { tag: "@sample-budget" }, () => {
  let server;
  test.beforeEach(async ({ page }) => {
    server = await enterSampleBudget(page);
  });
  test.afterEach(() => {
    expect(server.requests, "requests that reached for the server").toEqual([]);
  });

  test("every page shows the sample, and nothing reaches the server", async ({ page }) => {
    test.slow();
    const pages = [
      ["/", page.getByRole("heading", { name: "December 2022" })],
      ["/transactions", page.getByText(/of \d+$/)],
      ["/bills", page.getByRole("region", { name: "Next 30 days" }).getByText("Spotify").first()],
      ["/envelope-transfer", page.getByRole("button", { name: "Got Paid" })],
      ["/networth", page.getByRole("main").getByText("Car Loan").first()],
      ["/portfolio", page.getByRole("main").getByText("XEQT").first()],
      ["/reports/spending", page.getByRole("link", { name: /^Housing/ })],
      ["/reports/account", page.getByRole("main").getByText("Chequing").first()],
      ["/settings/budget", page.getByRole("main").getByText("Groceries").first()],
      ["/settings/accounts", page.getByRole("main").getByText("Savings").first()],
      ["/settings/vendors", page.getByRole("main").getByText("Costco").first()],
    ];
    for (const [path, ready] of pages) {
      await page.goto(path);
      await expect(ready, path).toBeVisible();
      await expect(banner(page), path).toBeVisible();
    }
    // The Dashboard's envelopes and the Accounts panel are the household's
    await page.goto("/");
    await expect(page.getByRole("row", { name: /^Groceries\b/ })).toBeVisible();
    await expect(sidebarItem(page, "Chequing")).toBeVisible();
    await expect(sidebarItem(page, "Portfolio")).toBeVisible();
  });

  test("spending opens an envelope's vendors, then a vendor's transactions", { tag: "@spending" }, async ({ page }) => {
    await page.goto("/reports/spending?range=12M");
    const line = (name) => page.getByRole("main").getByRole("link", { name: new RegExp(`^${name}`) });
    await line("Everyday").click();
    await line("Groceries").click();
    await expect(page.locator(".MuiChartsLegend-root")).toContainText("Costco");
    await line("Costco").click();
    await expect(page.getByRole("heading", { name: "Costco by month" })).toBeVisible();
    const transactions = page.getByRole("list", { name: "Transactions" }).getByRole("listitem");
    await expect(transactions.first()).toBeVisible();
    await expect(transactions.filter({ hasNotText: "Costco" })).toHaveCount(0);
    await page.goBack();
    await expect(line("Metro")).toBeVisible();
  });

  test("Settings lists only the budget's own sections", async ({ page }) => {
    await page.goto("/settings");
    const main = page.getByRole("main");
    for (const name of ["Budget Config", "Accounts", "Vendors"])
      await expect(main.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
    for (const name of ["Users and passkeys", "Assistant", "Display and updates", "Backups"])
      await expect(main.getByRole("link", { name: new RegExp(`^${name}`) })).toHaveCount(0);
  });

  test("a transaction added in the sample moves its envelope", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    const groceries = sidebarItem(page, "Groceries");
    const before = money(await groceries.textContent());

    await page.getByRole("button", { name: "add row" }).click();
    const newRow = firstDataRow(page);
    await newRow.getByRole("textbox", { name: "Amount" }).click();
    await page.keyboard.type("-50");
    for (const [field, option] of [
      ["Envelope", "Groceries"],
      ["Account", "Chequing"],
    ]) {
      await newRow.getByRole("combobox", { name: field }).fill(option.slice(0, 4));
      await page.getByRole("option", { name: option, exact: true }).click();
    }
    // Click away to save
    await page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).nth(2)
      .getByRole("gridcell").nth(1).click();
    await expect.poll(async () => money(await groceries.textContent())).toBeCloseTo(before - 50, 2);
  });

  test("Got Paid gives out the month's second half", async ({ page }) => {
    await page.goto("/envelope-transfer");
    const gotPaid = page.getByRole("button", { name: "Got Paid" });
    await expect(gotPaid).toHaveAccessibleDescription(/^Requires \$/);
    const available = sidebarItem(page, "Available to Budget");
    const before = money(await available.textContent());
    await gotPaid.click();
    // The second of December's two halves (the first paycheque gave out one)
    await expect(firstDataRow(page)).toContainText("Tue, Dec 20, 2022");
    await expect(firstDataRow(page)).toContainText("Auto Transfer 2");
    await expect.poll(async () => money(await available.textContent())).toBeLessThan(before);
  });

  test("what the sample doesn't do says so", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    await page.getByRole("button", { name: "account of current user" }).click();
    await page.getByRole("menuitem", { name: "Logout" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "isn't part of the sample budget" })).toBeVisible();
  });

  test("Leave goes back to your own budget", async ({ page }) => {
    await page.goto("/");
    await expect(banner(page)).toBeVisible();
    // From here on the user's own budget uses the server
    server.stop();
    await banner(page).getByRole("button", { name: "Leave" }).click();
    await expect(page.getByRole("row", { name: /^Available to Budget\b/ })).toContainText("$20,400.00", RELOADED);
    await expect(banner(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("row", { name: /^Available to Budget\b/ })).toContainText("$20,400.00");
    await expect(banner(page)).toHaveCount(0);

    // And Settings has the way back
    await page.goto("/settings/display");
    await page.getByRole("button", { name: "Open the sample budget" }).click();
    await expect(banner(page)).toBeVisible(RELOADED);
    await expect(page.getByRole("row", { name: /^Available to Budget\b/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /^Available to Budget\b/ })).not.toContainText("$20,400.00");
  });
});

// RERUN AFTER CHANGING A BUDGET QUERY (a view, a procedure, Got Paid's SQL,
// the reports or the lists' order): the sample budget works the same answers
// out in the browser (eb-frontend/src/SampleBudget/answers.js). This feeds
// the seed's rows, as the API lists them, through those functions and
// compares each answer with the server's. Here rather than in api.spec.js,
// whose tests run side by side with ones that change rows for a moment.
// `TEST_TAGS=@sample-budget yarn test` runs it.
test("the sample budget's answers match the server's", { tag: "@sample-budget" }, async ({ request }) => {
  const answers = await import(pathToFileURL(path.join(FRONTEND_DIR, "src/SampleBudget/answers.js")).href);
  const get = async (url) => {
    const response = await request.get(`/api/${url}`);
    expect(response.ok(), `GET ${url}`).toBe(true);
    return response.json();
  };
  const today = TEST_NOW.slice(0, 10);
  const [transaction, categoryTransfer, category, catGroup, account, vendor, netWorth, netWorthCategory, loan, timeOptions] =
    await Promise.all(
      [
        "transaction",
        "envelope-transfer",
        "category",
        "category/group",
        "account",
        "vendor",
        "networth",
        "networth/category",
        "networth/loan",
        "settings/timeOptions",
      ].map(get),
    );
  const db = { transaction, categoryTransfer, category, catGroup, account, vendor, netWorth, netWorthCategory, loan, timeOptions };
  // Rows whose order the server doesn't fix
  const sorted = (rows) => [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

  expect(answers.transactionList(db), "transactions' order").toEqual(transaction);
  expect(answers.categoryTransferList(db), "transfers' order").toEqual(categoryTransfer);
  expect(answers.categoryList(db), "envelopes' order").toEqual(category);
  expect(answers.vendorList(db), "vendors' order").toEqual(vendor);
  expect(answers.netWorthCategoryList(db), "net worth items' order").toEqual(netWorthCategory);
  expect(answers.accountList(db, true)).toEqual(await get("account?filterDeleted=true"));
  for (const filterHidden of [false, true]) {
    expect(answers.accountBalances(db, filterHidden)).toEqual(await get(`account/balance?filterHidden=${filterHidden}`));
    expect(answers.categoryBalances(db, filterHidden)).toEqual(await get(`category/balance?filterHidden=${filterHidden}`));
  }
  expect(answers.accountSettings(db)).toEqual(await get("account/settings"));

  // Every month of the seed, and the one after it
  const months = [...new Set(transaction.map((row) => row.transactionDate.slice(0, 7)))].sort();
  for (const month of [...months, "2023-01"]) {
    const date = `${month}-15`;
    expect(answers.dashboard(db, date), `Dashboard ${month}`).toEqual((await get(`dashboard?endDate=${date}`)).slice(0, 3));
    expect(answers.autoTransfers(db, date), `Got Paid ${date}`).toEqual(await get(`envelope-transfer/autoTransfer?date=${date}`));
    expect(sorted(answers.accountBalanceHistory(db, date)), `balances ${month}`).toEqual(
      sorted(await get(`reports/account/balance?endDate=${date}`)),
    );
    expect(answers.spending(db, date), `spending ${month}`).toEqual(await get(`reports/spending?endDate=${date}`));
    expect(answers.netWorthReport(db, date, today), `net worth ${month}`).toEqual(
      await get(`reports/networthReport?endDate=${date}`),
    );
  }
  expect(answers.autoTransfers(db, today)).toEqual(await get(`envelope-transfer/autoTransfer?date=${today}`));
  expect(answers.accountActivity(db, today)).toEqual(await get(`reports/account/activity?endDate=${today}`));
  expect(answers.accountActivity(db, today, [3, 4])).toEqual(
    await get(`reports/account/activity?endDate=${today}&filterCategories=3,4`),
  );
});

// RE-RECORD AFTER CHANGING WHAT THE PORTFOLIO'S GETs ANSWER: the sample's
// Portfolio is the backend's answers recorded by
// eb-backend/scripts/samplePortfolio.js (eb-frontend/src/SampleBudget/
// portfolio.json; how to run it: docs/code/sample-budget.md). This compares
// the recording's fields with the server's answers for the seed, so a field
// added, renamed or dropped fails here until the recording is made again.
test("the sample Portfolio's recording has the server's fields", { tag: "@sample-budget" }, async ({ request }) => {
  const recording = require(path.join(FRONTEND_DIR, "src/SampleBudget/portfolio.json"));
  const get = async (url) => {
    const response = await request.get(`/api/${url}`);
    expect(response.ok(), `GET ${url}`).toBe(true);
    return response.json();
  };
  const date = TEST_NOW.slice(0, 10);
  const [snapshot, holdingHistory, balances, accounts] = await Promise.all(
    [`portfolio?date=${date}`, `portfolio/holding-history?date=${date}`, `portfolio/balances?date=${date}`, "portfolio/accounts"].map(get),
  );
  // A row's field names, with the IDs in names like account1 or value2 left out
  const fields = (rows) => [...new Set(rows.flatMap((row) => Object.keys(row).map((key) => key.replace(/\d+$/, "<ID>"))))].sort();

  expect(Object.keys(recording.snapshot).sort(), "the snapshot").toEqual(Object.keys(snapshot).sort());
  for (const list of ["accounts", "securities", "activities", "holdings", "history"])
    expect(fields(recording.snapshot[list]), `the snapshot's ${list}`).toEqual(fields(snapshot[list]));
  expect(fields(recording.holdingHistory), "holding history").toEqual(fields(holdingHistory));
  expect(fields(recording.balances), "balances").toEqual(fields(balances));
  expect(fields(recording.accounts), "accounts").toEqual(fields(accounts));
});
