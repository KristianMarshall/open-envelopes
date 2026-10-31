// Edits through the UI, checked by reloading or via a second session. These
// change the seeded data, so the project runs after "pages" and the tests run
// in order, each starting from the previous one's state.
const { test, expect } = require("../support/test");
const { addSavedPasskey, savePasskey, submitLoginForm } = require("../support/passkey");
const { TEST_NOW, TEST_USER_EMAIL } = require("../support/config.cjs");

test.describe.configure({ mode: "serial" });

const row = (page, name) => page.getByRole("row", { name: new RegExp(`^${name}`) });
const sidebarItem = (page, name) =>
  page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });

async function openTransactions(page, count) {
  await page.goto("/transactions");
  await expect(page.getByText(new RegExp(`of ${count}$`))).toBeVisible();
}

// Clicking another row ends row editing and saves
async function saveRowByClickingAway(page) {
  await row(page, "Mon, Dec 19, 2022").getByRole("gridcell").first().click();
}

function waitForApi(page, method, path, options) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      new URL(response.url()).pathname === `/api/${path}` &&
      response.ok(),
    options,
  );
}

test("editing a transaction's memo saves it", async ({ page }) => {
  await openTransactions(page, 34);
  const transaction = row(page, "Sat, Dec 03, 2022");

  await transaction.getByRole("gridcell", { name: "Weekly shop" }).dblclick();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop and snacks");
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;

  await page.reload();
  await expect(transaction).toContainText("Weekly shop and snacks");
});

test("pressing Enter in the memo cell saves the row", async ({ page }) => {
  await openTransactions(page, 34);
  const transaction = row(page, "Sat, Nov 19, 2022");

  await transaction.getByRole("gridcell", { name: "Weekly shop" }).dblclick();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop for guests");
  // The grid's text editor debounces input (~200ms); an Enter sooner than a
  // person could press it is ignored, so pause as a user would
  await page.waitForTimeout(500);
  const saved = waitForApi(page, "PATCH", "transaction");
  await page.keyboard.press("Enter");
  await saved;

  await page.reload();
  await expect(transaction).toContainText("Weekly shop for guests");
});

test("adding a transaction updates account and envelope balances", async ({ page }) => {
  await openTransactions(page, 34);
  await page.getByRole("button", { name: "add row" }).click();

  // The header row is in its own rowgroup, so match the first row with cells
  const newRow = page
    .getByRole("grid")
    .getByRole("row")
    .filter({ has: page.getByRole("gridcell") })
    .first();
  await expect(newRow.getByRole("spinbutton", { name: "Day" })).toHaveText("20");
  // Amounts accept formulas (fast-formula-parser); the tooltip previews the result
  await newRow.getByRole("textbox", { name: "Amount" }).click();
  await page.keyboard.type("=-20-5.5");
  await expect(page.getByRole("tooltip")).toHaveText("-$25.50");
  for (const [field, option] of [
    ["Envelope", "Dining Out"],
    ["Account", "Cash"],
    ["Vendor", "Lakeside Bistro"],
  ]) {
    await newRow.getByRole("combobox", { name: field }).fill(option.slice(0, 4));
    await page.getByRole("option", { name: option, exact: true }).click();
  }
  await newRow.getByRole("gridcell").nth(5).getByRole("textbox").fill("Coffee");
  const created = waitForApi(page, "POST", "transaction");
  await saveRowByClickingAway(page);
  await created;

  await page.reload();
  await expect(page.getByText(/of 35$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022 -\\$25\\.50 Dining Out Cash Lakeside Bistro Coffee no")).toBeVisible();
  await expect(sidebarItem(page, "Cash")).toContainText("$25.82");
  await expect(sidebarItem(page, "Dining Out")).toContainText("$227.87");
});

test("searching filters transactions", async ({ page }) => {
  await openTransactions(page, 35);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("textbox", { name: "Search transactions" }).fill("Paycheque");
  await expect(page.getByText(/1–7 of 7$/)).toBeVisible();

  await page.getByRole("textbox", { name: "Search transactions" }).fill("");
  await expect(page.getByText(/of 35$/)).toBeVisible();
});

test("exporting CSV downloads the transactions", async ({ page }) => {
  await openTransactions(page, 35);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadEvent;

  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const csv = require("fs").readFileSync(await download.path(), "utf8");
  expect(csv.split("\n")[0]).toContain("Date");
  expect(csv).toContain("Coffee");
  expect(csv).toContain("Pending card charge");
});

test("deleting a transaction restores the balances", async ({ page }) => {
  await openTransactions(page, 35);
  await row(page, "Tue, Dec 20, 2022").getByRole("button", { name: "more" }).click();
  const deleted = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleted;

  await page.reload();
  await expect(page.getByText(/of 34$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022")).toHaveCount(0);
  await expect(sidebarItem(page, "Cash")).toContainText("$51.32");
  await expect(sidebarItem(page, "Dining Out")).toContainText("$253.37");
});

// Got Paid inserts without an SSE event; the grid picks up the new transfers
// from the revalidated loader data. The next test checks what was saved.
test("Got Paid shows the new transfers without reloading", async ({ page }) => {
  await page.goto("/envelope-transfer");
  await expect(page.getByText(/of 25$/)).toBeVisible();

  const gotPaid = page.getByRole("button", { name: "Got Paid" });
  await gotPaid.click();
  await expect(gotPaid).toHaveAccessibleDescription("No transfers to make");
  await expect(page.getByText(/of 31$/)).toBeVisible();
});

test("Got Paid made the month's second auto transfer", async ({ page }) => {
  await page.goto("/envelope-transfer");
  await expect(page.getByText(/of 31$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022")).toHaveCount(6);
  await expect(row(page, "Tue, Dec 20, 2022 \\$600\\.00 Available to Budget Rent Auto Transfer 2")).toBeVisible();
  await expect(sidebarItem(page, "Available to Budget")).toContainText("$19,350.00");
  await expect(sidebarItem(page, "Rent")).toContainText("$0.00");
  await expect(page.getByRole("button", { name: "Got Paid" })).toHaveAccessibleDescription(
    "No transfers to make",
  );
});

test("adding a net worth entry saves it", async ({ page }) => {
  await page.goto("/networth");
  await expect(page.getByText(/1–13 of 13$/)).toBeVisible();
  await page.getByRole("button", { name: "Transaction", exact: true }).click();

  const newRow = page
    .getByRole("grid")
    .getByRole("row")
    .filter({ has: page.getByRole("gridcell") })
    .first();
  await newRow.getByRole("textbox", { name: "Amount" }).fill("1000");
  await newRow.getByRole("combobox", { name: "Category" }).fill("Inv");
  await page.getByRole("option", { name: "Investments", exact: true }).click();
  await newRow.getByRole("gridcell").nth(3).getByRole("textbox").fill("Bonus");
  // The text editor debounces input; pause as a user would before Enter
  await page.waitForTimeout(500);
  const created = waitForApi(page, "POST", "networth");
  await page.keyboard.press("Enter");
  await created;
  await expect(page.getByText(/1–14 of 14$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022 \\$1,000\\.00 Investments Bonus")).toBeVisible();

  await page.reload();
  await expect(page.getByText(/1–14 of 14$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022 \\$1,000\\.00 Investments Bonus")).toBeVisible();
});

// A second session for the test user. The server doesn't echo events back to
// the session that made a change, so the observer must sign in separately.
async function openObserver(browser, { reloadAfterSignIn }) {
  // newContext applies the project's options, saved session included, unless
  // overridden with an empty one
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const observer = await context.newPage();
  await observer.clock.setFixedTime(new Date(TEST_NOW));
  const authenticator = await addSavedPasskey(observer);
  await observer.goto("/transactions");
  await submitLoginForm(observer, TEST_USER_EMAIL);
  await savePasskey(authenticator);
  if (reloadAfterSignIn) await observer.reload();
  await expect(observer.getByText(/of 34$/)).toBeVisible();
  return { context, observer };
}

async function editMemo(page, rowName, from, to) {
  await row(page, rowName).getByRole("gridcell", { name: from, exact: true }).dblclick();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(to);
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;
}

test("changes from another session appear without reloading", async ({ page, browser }) => {
  const { context, observer } = await openObserver(browser, { reloadAfterSignIn: true });

  await openTransactions(page, 34);
  await editMemo(page, "Sat, Oct 22, 2022", "Farmers market", "Farmers market haul");

  await expect(row(observer, "Sat, Oct 22, 2022")).toContainText("Farmers market haul");
  await context.close();
});

// The event stream opens once the layout loader sees a signed-in user, so
// signing in through the dialog starts live updates without a reload
test("live updates work straight after signing in", async ({ page, browser }) => {
  const { context, observer } = await openObserver(browser, { reloadAfterSignIn: false });

  await openTransactions(page, 34);
  await editMemo(page, "Fri, Nov 18, 2022", "Team lunch", "Team lunch and coffee");

  await expect(row(observer, "Fri, Nov 18, 2022")).toContainText("Team lunch and coffee");
  await context.close();
});
