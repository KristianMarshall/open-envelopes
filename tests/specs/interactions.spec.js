// Edits through the UI, checked by reloading or via a second session. These
// change the seeded data, so the project runs after "pages" and the tests run
// in order, each starting from the previous one's state.
const { test, expect } = require("../support/test");
const {
  SIGN_IN_HEADING,
  addSavedPasskey,
  addVirtualAuthenticator,
  savePasskey,
  signIn,
} = require("../support/passkey");
const { fakeGettingStartedUser } = require("../support/gettingStartedUser");
const { execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const zlib = require("zlib");
const {
  BACKEND_PORT,
  BACKUP_FILES,
  FRONTEND_PORT,
  MYSQL_CONTAINER,
  MYSQL_DATABASE,
  MYSQL_PASSWORD,
  STATUS_DIR,
  TEST_NOW,
  TEST_USER_EMAIL,
} = require("../support/config.cjs");
const { decryptBackup } = require("../../eb-backend/utils/backupCrypto");

test.describe.configure({ mode: "serial" });

// Transactions rows start with their selection checkbox's label
// Budget Config numbers its rows (A1 notation), so a name may follow a number
const row = (page, name) => page.getByRole("row", { name: new RegExp(`^(Select row )?(\\d+ )?${name}`) });
// Budget Config's Budget cell is edited in MUI's floating formula editor (a
// dialog over the focused cell, not an input inside it)
const budgetEditor = (page) => page.getByRole("dialog", { name: "Budget" }).locator("[contenteditable]");
const sidebarItem = (page, name) =>
  page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });

async function openTransactions(page, count) {
  await page.goto("/transactions");
  await expect(page.getByText(new RegExp(`of ${count}$`))).toBeVisible();
}

// Clicking another row ends row editing and saves
async function saveRowByClickingAway(page) {
  await row(page, "Mon, Dec 19, 2022").getByRole("gridcell").nth(1).click();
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

// A field in the Fields tab of the grid's charts panel (MUI's markup names
// only its options button)
const chartField = (page, name) =>
  page
    .locator("div")
    .filter({ has: page.getByText(name, { exact: true }) })
    .filter({ has: page.getByRole("button", { name: "Field options" }) })
    .last();

// Undo/redo helpers. The row of the seeded "Weekly shop" transaction is found
// by its ID, which stays the same while its date, memo and so on are edited
const shopRow = (page) => page.locator('[role="row"][data-id="25"]');

async function startEditingShopRow(page) {
  await shopRow(page).getByRole("gridcell").nth(6).dblclick();
}

async function chooseOption(page, scope, field, option) {
  await scope.getByRole("combobox", { name: field }).fill(option.slice(0, 4));
  // An envelope in the transaction form also says what it has left
  const name = option.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await page.getByRole("option", { name: new RegExp(`^${name}( ?\\$\\S+ (left|over))?$`) }).click();
}

// Clicks Undo or Redo (or presses the shortcut) and waits for the API call it makes
async function undoRedo(page, how, method = "PATCH", path = "transaction") {
  const saved = waitForApi(page, method, path);
  if (how === "Undo" || how === "Redo") await page.getByRole("button", { name: how }).click();
  else await page.keyboard.press(how);
  await saved;
}

test("editing a transaction's memo saves it", { tag: "@transactions" }, async ({ page }) => {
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

// Only @transactions: it edits the row the test above renamed, so it needs
// that test to have run (TEST_TAGS=@layout alone would skip it)
test.describe("a save that can't reach the server", { tag: "@transactions" }, () => {
  // Chromium logs the aborted request as a console error
  test.use({ allowedProblems: /Failed to load resource/ });

test("says what to check", async ({ page }) => {
  await openTransactions(page, 34);
  const transaction = row(page, "Sat, Dec 03, 2022");
  await transaction.getByRole("gridcell", { name: "Weekly shop and snacks" }).dblclick();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Never saved");
  await page.route("**/api/transaction", (route) =>
    route.request().method() === "PATCH" ? route.abort() : route.fallback(),
  );
  await saveRowByClickingAway(page);
  await expect(page.getByRole("alert")).toContainText(
    "Can't reach the budget's server. Check that it's running (and Docker, if it runs in Docker) and that this device is online.",
  );
  await page.unrouteAll({ behavior: "wait" });
  await page.reload();
  await expect(transaction).toContainText("Weekly shop and snacks");
});
});

// A proxy's 502 for the event stream (the backend restarting behind nginx or
// SWAG) makes the browser give up on it; MainLayout opens it again
test.describe("the live updates", { tag: "@layout" }, () => {
  test.use({ allowedProblems: /EventSource failed|HTTP 502|Failed to load resource/ });

test("come back after a proxy's 502, with a notice while they're down", async ({ page }) => {
  test.slow();
  let refused = 0;
  await page.route("**/api/events**", (route) => {
    refused += 1;
    return route.fulfill({ status: 502, contentType: "text/html", body: "<html>502 Bad Gateway</html>" });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
  const notice = page.getByRole("alert").filter({ hasText: "Can't reach the server. Changes won't save until it's back." });
  await expect(notice).toBeVisible({ timeout: 25_000 });
  // Tried again after 2, 4 and 8 seconds
  expect(refused).toBeGreaterThanOrEqual(3);

  const opened = page.waitForResponse((response) => response.url().includes("/api/events") && response.status() === 200, { timeout: 25_000 });
  await page.unrouteAll({ behavior: "wait" });
  await opened;
  await expect(notice).toBeHidden();
});

// A phone cuts the stream of an app in the background; its overdue timers run
// as it is shown again, so the notice used to flash on every return
test("time in the background doesn't bring the notice, and coming back reconnects at once", async ({ page }) => {
  const show = (state) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "visibilityState", { value, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  let refused = 0;
  await page.route("**/api/events**", (route) => {
    refused += 1;
    return route.fulfill({ status: 502, contentType: "text/html", body: "<html>502 Bad Gateway</html>" });
  });
  await page.clock.install({ time: new Date("2022-12-20T12:00:00") });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
  await expect.poll(() => refused).toBeGreaterThan(0);
  const notice = page.getByRole("alert").filter({ hasText: "Changes won't save until it's back." });

  await show("hidden");
  await page.clock.fastForward("10:00");
  await show("visible");
  await page.clock.runFor(1000);
  await expect(notice).toBeHidden();
  // Still down 15 seconds after coming back: now it says so
  await page.clock.fastForward(15_000);
  await expect(notice).toBeVisible();

  await show("hidden");
  await page.unrouteAll({ behavior: "wait" });
  const opened = page.waitForResponse((response) => response.url().includes("/api/events") && response.status() === 200);
  await show("visible");
  await opened;
  await expect(notice).toBeHidden();
});
});

// Privacy mode (src/Privacy/privacyMode.js): the top bar's eye shows every
// amount as $••••, on this device, until it is turned off. Each test has its
// own browser context, so the switch never reaches the next test.
test.describe("privacy mode", { tag: "@layout" }, () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  const hideButton = (page) => page.getByRole("button", { name: "Hide amounts" });
  const showButton = (page) => page.getByRole("button", { name: "Show amounts" });

  // The visible texts with a dollar amount in the page and the Accounts panel
  // (the assistant is left out: its chat isn't covered). Prices per share stay
  // in privacy mode, so the Portfolio's Price and Avg cost cells are skipped.
  const amountsShown = (page) =>
    page.evaluate(() => {
      const panels = [...document.querySelectorAll(".MuiDrawer-paper")].filter(
        (paper) => paper.querySelector("h5")?.textContent === "Accounts",
      );
      const found = [];
      for (const root of [document.querySelector("main"), ...panels]) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const element = walker.currentNode.parentElement;
          if (!/\$\d/.test(walker.currentNode.textContent)) continue;
          if (element.closest('[data-field="price"], [data-field="avgCost"]')) continue;
          if (element.checkVisibility({ visibilityProperty: true }))
            found.push(walker.currentNode.textContent);
        }
      }
      return found;
    });

  // Opens a page and waits until its amounts are drawn, hidden
  async function expectHiddenOn(page, path) {
    await page.goto(path);
    await expect(page.getByRole("main").getByText("$••••").first()).toBeVisible();
    expect(await amountsShown(page)).toEqual([]);
  }

  test("the top bar's eye hides every amount, a reload keeps it, and it turns off", async ({ page }) => {
    test.slow();
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    expect((await amountsShown(page)).length).toBeGreaterThan(0);
    await hideButton(page).click();
    await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
    // Flipped live, without a reload
    await expect.poll(() => amountsShown(page)).toEqual([]);

    for (const path of [
      "/transactions",
      "/bills",
      "/envelope-transfer",
      "/networth",
      "/reports/spending",
      "/reports/account",
      "/settings/budget",
      "/portfolio",
    ])
      await test.step(path, () => expectHiddenOn(page, path));
    // Percentages stay: the Portfolio's day change and gains
    await expect(page.getByRole("main").getByText(/\d\.\d{2}%$/).first()).toBeVisible();

    await page.reload();
    await expect(showButton(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("main").getByText("$••••").first()).toBeVisible();
    expect(await amountsShown(page)).toEqual([]);

    await showButton(page).click();
    await expect(hideButton(page)).toHaveAttribute("aria-pressed", "false");
    await expect.poll(async () => (await amountsShown(page)).length).toBeGreaterThan(0);
    await expect(page.getByRole("main").getByText("$••••")).toHaveCount(0);
  });

  test("a copied amount pastes its real value while amounts are hidden", { tag: "@transactions" }, async ({ page }) => {
    await openTransactions(page, 34);
    await hideButton(page).click();
    await expect(showButton(page)).toBeVisible();

    const amountCell = (id) => page.locator(`[role="row"][data-id="${id}"] [data-field="transactionAmt"]`);
    const ids = await page
      .getByRole("grid")
      .getByRole("row")
      .filter({ has: page.getByRole("gridcell") })
      .evaluateAll((rows) => rows.map((r) => Number(r.getAttribute("data-id"))));
    const storedAmount = async (id) =>
      (await (await page.request.get("/api/transaction")).json()).find((t) => t.transactionID === id).transactionAmt;
    const [from, to] = ids;
    const copied = await storedAmount(from);
    const before = await storedAmount(to);
    expect(copied).not.toBe(before);
    await expect(amountCell(from)).toHaveText("$••••");

    // The grid copies the cell's real text and pastes it back as the amount
    await amountCell(from).click();
    await page.keyboard.press("ControlOrMeta+C");
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\$\d/);
    const saved = waitForApi(page, "PATCH", "transaction");
    await amountCell(to).click();
    await page.keyboard.press("ControlOrMeta+V");
    await saved;
    await expect.poll(() => storedAmount(to)).toBe(copied);
    await expect(amountCell(to)).toHaveText("$••••");

    // Put the amount back for the tests after this one, and end with it off
    await undoRedo(page, "Undo");
    await expect.poll(() => storedAmount(to)).toBe(before);
    await showButton(page).click();
    await expect(hideButton(page)).toBeVisible();
  });
});

test("undoing and redoing a transaction memo edit restores the row", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 34);
  const transaction = row(page, "Sat, Nov 19, 2022");

  await transaction.getByRole("gridcell", { name: "Weekly shop" }).dblclick();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop with undo");
  const edited = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await edited;
  await expect(transaction).toContainText("Weekly shop with undo");

  const undoButton = page.getByRole("button", { name: "Undo" });
  await expect(undoButton).toBeEnabled();
  const undone = waitForApi(page, "PATCH", "transaction");
  await undoButton.click();
  await undone;
  await expect(transaction).toContainText("Weekly shop");

  const redoButton = page.getByRole("button", { name: "Redo" });
  await expect(redoButton).toBeEnabled();
  const redone = waitForApi(page, "PATCH", "transaction");
  await redoButton.click();
  await redone;
  await expect(transaction).toContainText("Weekly shop with undo");

  const restored = waitForApi(page, "PATCH", "transaction");
  await undoButton.click();
  await restored;
  await expect(transaction).toContainText("Weekly shop");

  await transaction.getByRole("gridcell", { name: "Weekly shop" }).dblclick();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop after undo");
  const editedAgain = page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      new URL(response.url()).pathname === "/api/transaction",
  );
  await saveRowByClickingAway(page);
  const editResponse = await editedAgain;
  expect(editResponse.status(), await editResponse.text()).toBe(200);
  await expect(transaction).toContainText("Weekly shop after undo");

  const finalUndo = waitForApi(page, "PATCH", "transaction");
  await undoButton.click();
  await finalUndo;
  await expect(transaction).toContainText("Weekly shop");
});

test("undo and redo cover every field of an edited transaction", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 34);
  const shop = shopRow(page);
  const original = await shop.textContent();

  await startEditingShopRow(page);
  await shop.getByRole("textbox", { name: "Amount" }).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("-50");
  await chooseOption(page, shop, "Envelope", "Dining Out");
  await chooseOption(page, shop, "Account", "Cash");
  await chooseOption(page, shop, "Vendor", "Lakeside Bistro");
  await shop.getByRole("checkbox").last().check();
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;
  // The row leaves edit mode a moment after the save answers
  await expect(shop).toContainText("-$50.00");
  await expect(shop).toContainText("Dining Out");
  await expect(shop).toContainText("Cash");
  await expect(shop).toContainText("Lakeside Bistro");

  await undoRedo(page, "Undo");
  await expect(shop).toHaveText(original);
  await page.reload();
  await expect(shop).toHaveText(original);

  // The history starts again after a reload: edit once more to check redo
  // against what the server holds
  await startEditingShopRow(page);
  await shop.getByRole("textbox", { name: "Amount" }).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("-50");
  const savedAgain = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await savedAgain;
  await undoRedo(page, "Undo");
  await undoRedo(page, "Redo");
  await expect(shop).toContainText("-$50.00");
  await page.reload();
  await expect(shop).toContainText("-$50.00");

  // Put the seeded values back for the tests that follow
  await startEditingShopRow(page);
  await shop.getByRole("textbox", { name: "Amount" }).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("-126.34");
  const restored = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await restored;
  await expect(shop).toHaveText(original);
});

test("pressing Enter in the vendor cell picks the highlighted vendor", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const shop = shopRow(page);
  const original = await shop.textContent();

  await startEditingShopRow(page);
  const vendor = shop.getByRole("combobox", { name: "Vendor" });
  await vendor.fill("Lake");
  await expect(page.getByRole("option").first()).toHaveText("Lakeside Bistro");
  // The first Enter only picks the vendor; the next one saves the row
  await page.keyboard.press("Enter");
  await expect(vendor).toHaveValue("Lakeside Bistro");
  await expect(page.getByRole("option")).toHaveCount(0);
  const saved = waitForApi(page, "PATCH", "transaction");
  await page.keyboard.press("Enter");
  await saved;
  await expect(shop).toContainText("Lakeside Bistro");

  await undoRedo(page, "Undo");
  await expect(shop).toHaveText(original);
});

test("Escape in the account cell cancels the edit without an error", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const shop = shopRow(page);
  const original = await shop.textContent();

  await startEditingShopRow(page);
  await shop.getByRole("combobox", { name: "Account" }).fill("Cas");
  await page.keyboard.press("Enter");
  // Escape also clears the field (clearOnEscape), which used to throw
  // reading the empty value; the test fails on any page error
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(shop).toHaveText(original);
});

test("Escape on a new row that was never saved removes it", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const editing = page.locator(".MuiDataGrid-row--editing");
  await page.getByRole("button", { name: "add row" }).click();
  await expect(editing).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(editing).toHaveCount(0);
  await expect(page.locator(".MuiDataGrid-row.tint-success")).toHaveCount(0);
});

// A row's colour is two layers (StripedDataGrid's rowColours.js): a tint for
// what it is (pending, new) and a shade on top (stripe, hover). Hover used to
// replace a pending row's orange on the 1st, 3rd, ... rows and not show at all
// on the others.
test("hovering a pending row shades it and keeps its orange, in either position", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const pending = row(page, "Mon, Dec 19, 2022");
  const layers = (locator) =>
    locator.evaluate((element) => {
      const style = getComputedStyle(element);
      return { tint: style.backgroundColor, shade: style.backgroundImage };
    });
  const expectHoverShades = async () => {
    await page.mouse.move(0, 0);
    const before = await layers(pending);
    expect(before.tint).toBe("rgba(237, 108, 2, 0.2)");
    await pending.hover();
    await expect.poll(async () => (await layers(pending)).shade).not.toBe(before.shade);
    expect((await layers(pending)).tint).toBe(before.tint);
  };

  // The newest row, so the first, striped
  await expect(pending).toHaveClass(/\bstripe\b/);
  await expectHoverShades();

  // The last of four, oldest first, so not striped
  await page.getByRole("textbox", { name: "Search transactions" }).fill("Lakeside");
  await expect(page.getByText(/of 4$/)).toBeVisible();
  await page.getByRole("columnheader", { name: "Date" }).click();
  await expect(page.getByRole("columnheader", { name: "Date" })).toHaveAttribute("aria-sort", "ascending");
  await expect(pending).not.toHaveClass(/\bstripe\b/);
  await expectHoverShades();

  // A new row is green, over an opaque background: the table scrolls under it
  await page.getByRole("button", { name: "add row" }).click();
  const added = page.locator(".MuiDataGrid-row--editing");
  await expect(added).toHaveClass(/\btint-success\b/);
  expect(await layers(added)).toMatchObject({
    tint: "rgb(255, 255, 255)",
    shade: expect.stringContaining("rgba(46, 125, 50, 0.2)"),
  });
  await page.keyboard.press("Escape");
  await expect(added).toHaveCount(0);
});

test("undo and redo cover a changed date", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 34);
  const shop = shopRow(page);
  await expect(shop).toContainText("Sat, Nov 19, 2022");

  await startEditingShopRow(page);
  await shop.getByRole("spinbutton", { name: "Day" }).click();
  await page.keyboard.type("15");
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;
  await expect(shop).toContainText("Tue, Nov 15, 2022");

  await undoRedo(page, "Undo");
  await expect(shop).toContainText("Sat, Nov 19, 2022");
  await undoRedo(page, "Redo");
  await expect(shop).toContainText("Tue, Nov 15, 2022");
  await page.reload();
  await expect(shop).toContainText("Tue, Nov 15, 2022");

  // Back to the seeded date (a new history after the reload)
  await startEditingShopRow(page);
  await shop.getByRole("spinbutton", { name: "Day" }).click();
  await page.keyboard.type("19");
  const restored = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await restored;
  await expect(shop).toContainText("Sat, Nov 19, 2022");
});

test("several edits are undone and redone in order; opening a row without changing it records nothing", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 34);
  const shop = shopRow(page);
  const memo = (text) => shop.getByRole("gridcell", { name: text, exact: true });
  const editMemo = async (text) => {
    await startEditingShopRow(page);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(text);
    const saved = waitForApi(page, "PATCH", "transaction");
    await saveRowByClickingAway(page);
    await saved;
    await expect(memo(text)).toBeVisible();
  };

  await editMemo("Weekly shop one");
  await editMemo("Weekly shop two");

  // Opening a row and leaving it as it was isn't a step
  await startEditingShopRow(page);
  await saveRowByClickingAway(page);
  await expect(memo("Weekly shop two")).toBeVisible();

  await undoRedo(page, "Undo");
  await expect(memo("Weekly shop one")).toBeVisible();
  await undoRedo(page, "Undo");
  await expect(memo("Weekly shop")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await undoRedo(page, "Redo");
  await expect(memo("Weekly shop one")).toBeVisible();
  await undoRedo(page, "Redo");
  await expect(memo("Weekly shop two")).toBeVisible();
  await expect(page.getByRole("button", { name: "Redo" })).toBeDisabled();

  await page.reload();
  await expect(memo("Weekly shop two")).toBeVisible();
  // The history is empty after a reload, which is fine
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await editMemo("Weekly shop");
});

test("undo and redo work with the keyboard shortcuts", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 34);
  const shop = shopRow(page);
  const memo = (text) => shop.getByRole("gridcell", { name: text, exact: true });

  await startEditingShopRow(page);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop shortcut");
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;
  await expect(memo("Weekly shop shortcut")).toBeVisible();

  // In a field being edited, Ctrl+Z is the browser's own undo of the typing,
  // not the grid's
  await startEditingShopRow(page);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop typed");
  const field = shop.getByRole("textbox").nth(1);
  await expect(field).toHaveValue("Weekly shop typed");
  await page.keyboard.press("ControlOrMeta+Z");
  await expect(field).not.toHaveValue("Weekly shop typed");
  await page.keyboard.press("Escape");
  await expect(memo("Weekly shop shortcut")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  // Back on the grid (the cell that was clicked has focus)
  await shop.getByRole("gridcell").nth(1).click();
  await undoRedo(page, "ControlOrMeta+Z");
  await expect(memo("Weekly shop")).toBeVisible();
  await undoRedo(page, "ControlOrMeta+Shift+Z");
  await expect(memo("Weekly shop shortcut")).toBeVisible();
  await undoRedo(page, "ControlOrMeta+Z");
  await expect(memo("Weekly shop")).toBeVisible();
  await undoRedo(page, "ControlOrMeta+Y");
  await expect(memo("Weekly shop shortcut")).toBeVisible();
  await undoRedo(page, "ControlOrMeta+Z");
  await expect(memo("Weekly shop")).toBeVisible();

  await page.reload();
  await expect(memo("Weekly shop")).toBeVisible();
});

// The history is global: its buttons are in the top bar and a step runs on any
// page (the grid shows the result when it is open)
test("undo and redo from another page say what they did", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const memo = (text) => shopRow(page).getByRole("gridcell", { name: text, exact: true });

  await startEditingShopRow(page);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop elsewhere");
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;

  // Client-side navigation keeps the history
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).not.toHaveURL(/transactions/);
  await page.getByRole("button", { name: "Undo" }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("Undo edit transaction");

  await undoRedo(page, "Undo");
  await expect(page.getByRole("alert")).toHaveText("Undid: edit transaction");
  // The page doesn't change
  await expect(page).not.toHaveURL(/transactions/);
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await undoRedo(page, "Redo");
  await expect(page.getByRole("alert")).toHaveText("Redid: edit transaction");

  // The grid fetches its rows when it opens; the step is still undoable there
  await page.getByRole("link", { name: "Transactions" }).first().click();
  await expect(memo("Weekly shop elsewhere")).toBeVisible();
  await undoRedo(page, "Undo");
  await expect(memo("Weekly shop")).toBeVisible();
  await page.reload();
  await expect(memo("Weekly shop")).toBeVisible();
});

// The list beside Undo takes back one change and leaves the later ones
test("a change is undone by itself from the list of recent changes", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const memo = (transaction, text) => transaction.getByRole("gridcell", { name: text, exact: true });
  const shop = shopRow(page);
  const other = page.locator('[role="row"][data-id="26"]');
  const before = await other.getByRole("gridcell").nth(6).textContent();
  const editMemo = async (transaction, text) => {
    await transaction.getByRole("gridcell").nth(6).dblclick();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(text);
    const saved = waitForApi(page, "PATCH", "transaction");
    await saveRowByClickingAway(page);
    await saved;
    await expect(memo(transaction, text)).toBeVisible();
  };
  await expect(page.getByRole("button", { name: "Recent changes" })).toBeDisabled();
  await editMemo(shop, "Weekly shop one");
  await editMemo(other, "By itself");
  await editMemo(shop, "Weekly shop two");

  await page.getByRole("button", { name: "Recent changes" }).click();
  const list = page.getByRole("dialog", { name: "Recent changes" });
  const changes = list.getByRole("listitem");
  await expect(changes).toHaveCount(3);
  // The same row was edited again since
  await expect(changes.nth(2)).toContainText("Undo this first: edit transaction");
  await expect(changes.nth(2).getByRole("button")).toHaveCount(0);
  const undone = waitForApi(page, "PATCH", "transaction");
  await changes.nth(1).getByRole("button", { name: /^Undo edit transaction: .+\$/ }).click();
  await undone;
  await expect(list).toBeHidden();
  await expect(page.getByRole("alert")).toHaveText("Undid: edit transaction");
  await expect(other.getByRole("gridcell").nth(6)).toHaveText(before);
  await expect(memo(shop, "Weekly shop two")).toBeVisible();

  await undoRedo(page, "Undo");
  await undoRedo(page, "Undo");
  await expect(memo(shop, "Weekly shop")).toBeVisible();

  // The undone ones are listed too, the last one undone first, and one can be
  // redone by itself unless another has to be done before it
  await page.getByRole("button", { name: "Recent changes" }).click();
  await expect(list.getByRole("list", { name: "Recent changes" })).toHaveCount(0);
  const undoneChanges = list.getByRole("list", { name: "Undone" }).getByRole("listitem");
  await expect(undoneChanges).toHaveCount(3);
  await expect(undoneChanges.nth(1)).toContainText("Redo this first: edit transaction");
  const redone = waitForApi(page, "PATCH", "transaction");
  await undoneChanges.nth(2).getByRole("button", { name: /^Redo edit transaction/ }).click();
  await redone;
  await expect(page.getByRole("alert")).toHaveText("Redid: edit transaction");
  await expect(memo(other, "By itself")).toBeVisible();
  await expect(memo(shop, "Weekly shop")).toBeVisible();
  await undoRedo(page, "Undo");
  await expect(other.getByRole("gridcell").nth(6)).toHaveText(before);
});

test("Ctrl+Z works outside the grid, not in a dialog", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const memo = (text) => shopRow(page).getByRole("gridcell", { name: text, exact: true });

  await startEditingShopRow(page);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop outside");
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;
  await expect(memo("Weekly shop outside")).toBeVisible();

  // A modal dialog owns the keyboard: nothing is undone behind it
  await page.getByRole("checkbox", { name: "Select row" }).first().check();
  await page.getByRole("button", { name: "Delete selected (1)" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const patches = [];
  page.on("request", (request) => request.method() === "PATCH" && patches.push(request.url()));
  await page.keyboard.press("ControlOrMeta+Z");
  await page.waitForTimeout(300);
  expect(patches).toEqual([]);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Focus is on the top bar, not in the grid
  await page.getByRole("img", { name: "logo" }).click();
  await undoRedo(page, "ControlOrMeta+Z");
  await expect(page.getByRole("alert")).toHaveText("Undid: edit transaction");
  await expect(memo("Weekly shop")).toBeVisible();
});

test("a step is dropped when a second session changes the row", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 34);
  const memo = (text) => shopRow(page).getByRole("gridcell", { name: text, exact: true });

  await startEditingShopRow(page);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop mine");
  const saved = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await saved;
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  // The request has no tab ID, so the server tells this tab about it
  const response = await page.request.patch("/api/transaction", {
    data: { transactionID: 25, transactionMemo: "Weekly shop theirs" },
  });
  expect(response.ok()).toBe(true);
  await expect(memo("Weekly shop theirs")).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

  // Put the memo back for the tests that follow
  await page.request.patch("/api/transaction", { data: { transactionID: 25, transactionMemo: "Weekly shop" } });
  await expect(memo("Weekly shop")).toBeVisible();
});

test.describe("when saving an undo fails", { tag: "@transactions" }, () => {
  // The 500 this test provokes
  test.use({ allowedProblems: /HTTP 500|status of 500/ });

  test("an error is shown, nothing changes and the step can be retried", async ({ page }) => {

    await openTransactions(page, 34);
    const shop = shopRow(page);
    const memo = (text) => shop.getByRole("gridcell", { name: text, exact: true });

    await startEditingShopRow(page);
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Weekly shop failing");
    const saved = waitForApi(page, "PATCH", "transaction");
    await saveRowByClickingAway(page);
    await saved;
    await expect(memo("Weekly shop failing")).toBeVisible();

    const failing = (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { error: "Could not save" } })
        : route.fallback();
    await page.route("**/api/transaction", failing);
    const failed = page.waitForResponse(
      (response) => response.request().method() === "PATCH" && response.status() === 500,
    );
    await page.getByRole("button", { name: "Undo" }).click();
    await failed;
    await expect(page.getByRole("alert")).toContainText("Could not save");
    // Neither the grid nor the server changed, and the step is still there
    await expect(memo("Weekly shop failing")).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Redo" })).toBeDisabled();

    await page.unroute("**/api/transaction", failing);
    await undoRedo(page, "Undo");
    await expect(memo("Weekly shop")).toBeVisible();
    await page.reload();
    await expect(memo("Weekly shop")).toBeVisible();
  });
});

// Regression: a loader refresh from one undo or redo used to land while the
// next edit was still saving. It made the grid fire columnsChange, MUI judged
// the not-yet-saved edit stale and cleared the whole history, leaving Undo and
// Redo disabled. Slow responses make the overlap certain instead of a race.
test("an edit stays undoable while the API is slow", { tag: "@transactions" }, async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("**/api/**", async (route) => {
    if (!/\/api\/(events|user)/.test(route.request().url())) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    await route.continue();
  });

  // Each of the page's requests waits a second, some one after another
  await page.goto("/transactions");
  await expect(page.getByText(/of 34$/)).toBeVisible({ timeout: 20_000 });
  const transaction = row(page, "Sat, Nov 19, 2022");
  const memo = (text) => transaction.getByRole("gridcell", { name: text, exact: true });
  const edit = async (text) => {
    await transaction.getByRole("gridcell", { name: "Weekly shop" }).dblclick();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(text);
    const saved = waitForApi(page, "PATCH", "transaction");
    await saveRowByClickingAway(page);
    await saved;
    await expect(memo(text)).toBeVisible();
  };
  const step = async (name, text) => {
    const saved = waitForApi(page, "PATCH", "transaction");
    await page.getByRole("button", { name }).click({ timeout: 5000 });
    await saved;
    await expect(memo(text)).toBeVisible();
  };

  await edit("Weekly shop slow");
  await step("Undo", "Weekly shop");
  await step("Redo", "Weekly shop slow");
  await step("Undo", "Weekly shop");
  await edit("Weekly shop slow again");
  await step("Undo", "Weekly shop");
});

test("pressing Enter in the memo cell saves the row", { tag: "@transactions" }, async ({ page }) => {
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

test("adding a transaction updates account and envelope balances", { tag: "@transactions" }, async ({ page }) => {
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
  await expect(page.getByRole("tooltip")).toHaveText("-$25.50 spent");
  // Without an envelope and an account the row isn't saved, and both cells
  // are outlined in red
  const posts = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/api/transaction")) posts.push(request);
  });
  await saveRowByClickingAway(page);
  for (const field of ["Envelope", "Account"])
    await expect(newRow.getByRole("gridcell").filter({ has: page.getByRole("combobox", { name: field }) }))
      .toHaveCSS("box-shadow", /inset/);
  await expect(newRow.getByRole("gridcell").filter({ has: page.getByRole("combobox", { name: "Vendor" }) }))
    .toHaveCSS("box-shadow", "none");
  expect(posts).toEqual([]);
  for (const [field, option] of [
    ["Envelope", "Dining Out"],
    ["Account", "Cash"],
    ["Vendor", "Lakeside Bistro"],
  ]) {
    await newRow.getByRole("combobox", { name: field }).fill(option.slice(0, 4));
    await page.getByRole("option", { name: option, exact: true }).click();
  }
  await newRow.getByRole("gridcell").nth(6).getByRole("textbox").fill("Coffee");
  const created = waitForApi(page, "POST", "transaction");
  await saveRowByClickingAway(page);
  await created;

  await page.reload();
  await expect(page.getByText(/of 35$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022 -\\$25\\.50 Dining Out Cash Lakeside Bistro Coffee no")).toBeVisible();
  await expect(sidebarItem(page, "Cash")).toContainText("$25.82");
  await expect(sidebarItem(page, "Dining Out")).toContainText("$227.87");
});

test("searching filters transactions", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 35);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("textbox", { name: "Search transactions" }).fill("Paycheque");
  await expect(page.getByText(/1–7 of 7$/)).toBeVisible();

  await page.getByRole("textbox", { name: "Search transactions" }).fill("");
  await expect(page.getByText(/of 35$/)).toBeVisible();
});

test("exporting CSV downloads the transactions", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 35);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadEvent;

  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const csv = fs.readFileSync(await download.path(), "utf8");
  expect(csv.split("\n")[0]).toContain("Date");
  expect(csv).toContain("Coffee");
  expect(csv).toContain("Pending card charge");
});

// Charts from the grid (Data Grid Premium's charts integration): the Chart
// button opens MUI's panel, and the chart shows above the grid, following its
// grouping. Only the view changes, no data.
test("a chart of spending per envelope from the Chart button", { tag: "@transactions" }, async ({ page }) => {
  await page.goto("/transactions");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  const chart = page.getByRole("region", { name: "Chart" });
  // A grouped grid is a treegrid
  const grid = page.locator(".MuiDataGrid-root");
  await expect(chart).toBeHidden();
  const fullHeight = (await grid.boundingBox()).height;

  // A chart draws one point per row unless the grid is grouped, so group first
  await page.getByRole("columnheader", { name: "Envelope" }).hover();
  await page.getByRole("columnheader", { name: "Envelope" }).getByRole("button", { name: /menu/i }).click();
  await page.getByRole("menuitem", { name: "Group by Envelope" }).click();
  await expect(page.getByText(/1–7 of 7$/)).toBeVisible();

  // The panel: a chart type, then the fields (the hidden Spent column is
  // spending as positive amounts)
  await page.getByRole("button", { name: "Chart", exact: true }).click();
  await page.getByRole("button", { name: "Column", exact: true }).click();
  await page.getByRole("tab", { name: "Fields" }).click();
  await chartField(page, "Spent").getByRole("button", { name: "Field options" }).click();
  await page.getByRole("menuitem", { name: "Add to Series" }).click();
  await chartField(page, "Envelope").getByRole("button", { name: "Field options" }).click();
  await page.getByRole("menuitem", { name: "Add to Categories" }).click();
  await page.getByRole("button", { name: "Close charts configuration" }).click();

  // The chart sits above the grid, with names (not IDs) and currency; the
  // grid gets shorter and the page doesn't scroll
  await expect(chart).toBeVisible();
  await expect(chart.getByText("Spent (sum)")).toBeVisible();
  await expect(chart.getByText("Groceries", { exact: true })).toBeVisible();
  await expect(chart.getByText(/^\$[\d,]+$/).first()).toBeVisible();
  const [chartBox, gridBox] = await Promise.all([chart.boundingBox(), grid.boundingBox()]);
  expect(gridBox.y).toBeGreaterThanOrEqual(chartBox.y + chartBox.height);
  expect(gridBox.height).toBeLessThan(fullHeight - 300);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);

  // Closing it gives the grid its height back
  await chart.getByRole("button", { name: "Close chart" }).click();
  await expect(chart).toBeHidden();
  await expect.poll(async () => (await grid.boundingBox()).height).toBe(fullHeight);

  // Reset view clears what is left (the grouping and a search) in one go
  await page.getByRole("textbox", { name: "Search transactions" }).fill("Coffee");
  // The search applies after a pause (the footer said "of 7" while grouped)
  await expect(page.getByText(/1–7 of 7$/)).toBeHidden();
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.getByText(/of 35$/)).toBeVisible();
  await expect(page.getByRole("treegrid")).toHaveCount(0);
  await expect(page.getByRole("columnheader", { name: "Envelope" })).toHaveCount(1);
});

test("undoing an added transaction deletes it and redoing creates it again", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 35);
  await page.getByRole("button", { name: "add row" }).click();
  const newRow = page
    .getByRole("grid")
    .getByRole("row")
    .filter({ has: page.getByRole("gridcell") })
    .first();
  await newRow.getByRole("textbox", { name: "Amount" }).click();
  await page.keyboard.type("-7");
  await chooseOption(page, newRow, "Envelope", "Dining Out");
  await chooseOption(page, newRow, "Account", "Cash");
  await newRow.getByRole("gridcell").nth(6).getByRole("textbox").fill("Undo me");
  const created = waitForApi(page, "POST", "transaction");
  await saveRowByClickingAway(page);
  await created;
  // The footer counts the table's own rows, not the ones held at its top
  await expect(page.getByText("Just added · 1")).toBeVisible();
  const added = page.getByRole("row", { name: /Undo me/ });
  await expect(added).toHaveCount(1);

  await undoRedo(page, "Undo", "DELETE");
  await expect(page.getByText(/of 35$/)).toBeVisible();
  await expect(added).toHaveCount(0);
  await undoRedo(page, "Redo", "POST");
  await expect(added).toHaveCount(1);
  await page.reload();
  await expect(page.getByText(/of 36$/)).toBeVisible();

  // Delete it for the tests that follow
  await expect(added).toHaveCount(1);
  await added.getByRole("button", { name: "more" }).click();
  const deleted = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleted;
  await expect(page.getByText(/of 35$/)).toBeVisible();
});

test("a deleted transaction can be restored and edited, and the edit undone", { tag: "@transactions" }, async ({ page }) => {

  await openTransactions(page, 35);
  const shop = shopRow(page);
  const memo = (text) => shop.getByRole("gridcell", { name: text, exact: true });
  const original = await shop.textContent();

  await shop.getByRole("button", { name: "more" }).click();
  const deleted = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleted;
  await expect(shop).toHaveCount(0);

  await undoRedo(page, "Undo", "POST");
  await expect(shop).toHaveText(original);

  // Editing the restored row drops the (undone) delete from the history
  await startEditingShopRow(page);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Weekly shop restored");
  const edited = waitForApi(page, "PATCH", "transaction");
  await saveRowByClickingAway(page);
  await edited;
  await expect(memo("Weekly shop restored")).toBeVisible();
  await expect(page.getByRole("button", { name: "Redo" })).toBeDisabled();

  await undoRedo(page, "Undo");
  await expect(shop).toHaveText(original);
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await page.reload();
  await expect(shop).toHaveText(original);
  await expect(page.getByText(/of 35$/)).toBeVisible();
});

test("a split is undone and redone as one step", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 35);
  const transactions = async () => getJson(page, "transaction");
  const shop = async () => (await transactions()).find((t) => t.transactionID === 25);
  const before = await shop();
  expect(before.transactionAmt).toBe(-126.34);

  await shopRow(page).getByRole("button", { name: "more" }).click();
  const halved = waitForApi(page, "PATCH", "transaction");
  const created = waitForApi(page, "POST", "transaction");
  await page.getByRole("menuitem", { name: "Split" }).click();
  await halved;
  const { insertId } = await (await created).json();
  await expect(page.getByText(/of 36$/)).toBeVisible();
  expect(await shop()).toMatchObject({ transactionAmt: -63.17, transactionMemo: `${before.transactionMemo} (split)` });
  const other = (await transactions()).find((t) => t.transactionID === insertId);
  expect(other).toMatchObject({ transactionAmt: -63.17, transactionMemo: `${before.transactionMemo} (split)`, categoryID: before.categoryID });

  // Both halves go with one Undo, with the new row still being edited
  await undoRedo(page, "Undo", "DELETE");
  await expect(page.getByRole("alert")).toHaveText("Undid: split transaction");
  await expect(page.getByText(/of 35$/)).toBeVisible();
  expect(await shop()).toEqual(before);
  expect((await transactions()).find((t) => t.transactionID === insertId)).toBeUndefined();
  await expect(shopRow(page).getByRole("gridcell", { name: "$126.34" })).toBeVisible();

  // Redo brings the new row back under its ID
  await undoRedo(page, "Redo", "POST");
  await expect(page.getByRole("alert")).toHaveText("Redid: split transaction");
  await expect(page.getByText(/of 36$/)).toBeVisible();
  expect(await shop()).toMatchObject({ transactionAmt: -63.17 });
  expect((await transactions()).find((t) => t.transactionID === insertId)).toMatchObject({ transactionAmt: -63.17 });
  await expect(page.locator(`[role="row"][data-id="${insertId}"]`)).toHaveCount(1);

  // Back to the seeded data for the tests that follow
  await undoRedo(page, "Undo", "DELETE");
  await expect(page.getByText(/of 35$/)).toBeVisible();
  expect(await shop()).toEqual(before);
});

test("deleting a transaction restores the balances", { tag: "@transactions" }, async ({ page }) => {
  await openTransactions(page, 35);
  await row(page, "Tue, Dec 20, 2022").getByRole("button", { name: "more" }).click();
  const deleted = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleted;
  await expect(row(page, "Tue, Dec 20, 2022")).toHaveCount(0);

  const restored = waitForApi(page, "POST", "transaction");
  await page.getByRole("button", { name: "Undo" }).click();
  await restored;
  await expect(row(page, "Tue, Dec 20, 2022")).toHaveCount(1);

  const deletedAgain = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("button", { name: "Redo" }).click();
  await deletedAgain;
  await expect(row(page, "Tue, Dec 20, 2022")).toHaveCount(0);

  await page.reload();
  await expect(page.getByText(/of 34$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022")).toHaveCount(0);
  await expect(sidebarItem(page, "Cash")).toContainText("$51.32");
  await expect(sidebarItem(page, "Dining Out")).toContainText("$253.37");
});

// Bulk delete with the selection checkboxes. Each test leaves the data as it
// found it (34 transactions), since later tests assert on the counts.
test.describe("deleting selected transactions", { tag: "@transactions" }, () => {
  // The rows with cells (the header row has its own rowgroup)
  const dataRows = (page) =>
    page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") });
  const byId = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const deleteSelected = (page, count) =>
    page.getByRole("button", { name: `Delete selected (${count})` });
  // The sidebar's balances
  const balances = async (page) => (await page.getByRole("listitem").allTextContents()).join("|");
  const serverIDs = async (page) =>
    (await (await page.request.get("/api/transaction")).json()).map((transaction) => transaction.transactionID);
  const confirmDelete = (page) => page.getByRole("button", { name: "Delete", exact: true }).click();

  // Ticks the checkboxes of the first `n` saved rows and returns their IDs
  async function selectFirstRows(page, n) {
    const rows = dataRows(page);
    const ids = [];
    for (let i = 0; i < n; i++) {
      ids.push(Number(await rows.nth(i).getAttribute("data-id")));
      await rows.nth(i).getByRole("checkbox", { name: "Select row" }).check();
    }
    return ids;
  }

  const deleteRequest = (page) =>
    page.waitForRequest(
      (request) => request.method() === "DELETE" && new URL(request.url()).pathname === "/api/transaction",
    );

  test("selected transactions are deleted in one request and one undo brings them back", async ({ page }) => {
    await openTransactions(page, 34);
    await expect(page.getByRole("button", { name: /^Delete selected/ })).toHaveCount(0);
    const before = await balances(page);
    const ids = await selectFirstRows(page, 3);
    await expect(deleteSelected(page, 3)).toBeVisible();

    await deleteSelected(page, 3).click();
    await expect(page.getByRole("dialog", { name: "Delete 3 transactions?" })).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText("Undo");
    const request = deleteRequest(page);
    const deleted = waitForApi(page, "DELETE", "transaction");
    await confirmDelete(page);
    expect((await request).postDataJSON()).toEqual({ ids });
    await deleted;

    await expect(page.getByText(/of 31$/)).toBeVisible();
    for (const id of ids) await expect(byId(page, id)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Delete selected/ })).toHaveCount(0);
    await expect.poll(() => balances(page)).not.toBe(before);
    expect(await serverIDs(page)).not.toEqual(expect.arrayContaining(ids));

    // One Undo restores all three, with the same IDs and balances
    await undoRedo(page, "Undo", "POST");
    await expect(page.getByRole("alert")).toHaveText("Undid: delete 3 transactions");
    await expect(page.getByText(/of 34$/)).toBeVisible();
    for (const id of ids) await expect(byId(page, id)).toHaveCount(1);
    await expect.poll(() => balances(page)).toBe(before);
    expect(await serverIDs(page)).toEqual(expect.arrayContaining(ids));
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

    // Redo deletes them again, in one request
    const redoRequest = deleteRequest(page);
    await undoRedo(page, "Redo", "DELETE");
    expect((await redoRequest).postDataJSON()).toEqual({ ids });
    await expect(page.getByText(/of 31$/)).toBeVisible();
    expect(await serverIDs(page)).not.toEqual(expect.arrayContaining(ids));

    // Put them back for the tests that follow
    await undoRedo(page, "Undo", "POST");
    await expect(page.getByText(/of 34$/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/of 34$/)).toBeVisible();
    for (const id of ids) await expect(byId(page, id)).toHaveCount(1);
    await expect.poll(() => balances(page)).toBe(before);
  });

  test("cancelling the dialog deletes nothing", async ({ page }) => {
    await openTransactions(page, 34);
    await selectFirstRows(page, 2);
    const requests = [];
    page.on("request", (request) => {
      if (request.method() === "DELETE") requests.push(request.url());
    });
    await deleteSelected(page, 2).click();
    await expect(page.getByRole("dialog", { name: "Delete 2 transactions?" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(/of 34$/)).toBeVisible();
    // The selection is kept
    await expect(deleteSelected(page, 2)).toBeVisible();
    expect(requests).toEqual([]);
  });

  test("the header checkbox selects only the visible page", async ({ page }) => {
    await openTransactions(page, 34);
    await page.getByRole("columnheader").first().getByRole("checkbox").check();
    const visible = await dataRows(page).count();
    expect(visible).toBeLessThan(34);
    await expect(deleteSelected(page, visible)).toBeVisible();
  });

  test("Delete and Backspace on a cell open the dialog for the selection", async ({ page }) => {
    await openTransactions(page, 34);
    const ids = await selectFirstRows(page, 2);
    // A cell of an unselected row: the key acts on the selection, not the row
    const rows = dataRows(page);
    await rows.nth(3).getByRole("gridcell").nth(1).click();
    await page.keyboard.press("Delete");
    await expect(page.getByRole("dialog", { name: "Delete 2 transactions?" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // The row didn't start editing (the grid's own meaning of the key)
    await expect(rows.nth(3).getByRole("textbox")).toHaveCount(0);

    await rows.nth(3).getByRole("gridcell").nth(1).click();
    await page.keyboard.press("Backspace");
    await expect(page.getByRole("dialog", { name: "Delete 2 transactions?" })).toBeVisible();
    const request = deleteRequest(page);
    await confirmDelete(page);
    expect((await request).postDataJSON()).toEqual({ ids });
    await expect(page.getByText(/of 32$/)).toBeVisible();

    await undoRedo(page, "Undo", "POST");
    await expect(page.getByText(/of 34$/)).toBeVisible();
    for (const id of ids) await expect(byId(page, id)).toHaveCount(1);
  });

  test("Delete keeps its usual meaning without a selection and in a row being edited", async ({ page }) => {
    await openTransactions(page, 34);
    const memo = shopRow(page).locator('[data-field="transactionMemo"]');
    const original = await memo.textContent();

    // Nothing selected: the grid clears the cell and starts editing the row
    await memo.click();
    await page.keyboard.press("Delete");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(memo.getByRole("textbox")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(memo).toHaveText(original);

    // Rows selected, but in a row being edited the key belongs to the field
    await selectFirstRows(page, 1);
    await startEditingShopRow(page);
    await memo.getByRole("textbox").press("End");
    await memo.getByRole("textbox").press("Backspace");
    await memo.getByRole("textbox").press("Delete");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(memo.getByRole("textbox")).toHaveValue(original.slice(0, -1));
    await page.keyboard.press("Escape");
    await expect(memo).toHaveText(original);
    await expect(page.getByText(/of 34$/)).toBeVisible();
  });

  test.describe("the bulk delete API", () => {
    // These requests are refused with 400 on purpose
    test.use({ allowedProblems: /HTTP 400/ });

    test("refuses an unknown ID without deleting anything, and invalid lists", async ({ page }) => {
      await openTransactions(page, 34);
      const known = await serverIDs(page);
      const del = (data) => page.request.fetch("/api/transaction", { method: "DELETE", data });

      const unknown = await del({ ids: [known[0], 999999] });
      expect(unknown.status()).toBe(400);
      expect(await unknown.text()).toContain("Transaction not found.");
      expect(await serverIDs(page)).toHaveLength(34);

      const tooMany = Array.from({ length: 501 }, (_, i) => i + 1);
      for (const ids of [[], "5", [known[0], known[0]], [known[0], "x"], [known[0], -1], [known[0], null], tooMany, {}]) {
        expect((await del({ ids })).status(), JSON.stringify(ids).slice(0, 40)).toBe(400);
      }
      expect(await serverIDs(page)).toHaveLength(34);
    });

    test("a single { id } still works", async ({ page }) => {
      await openTransactions(page, 34);
      // Create a copy of a transaction and delete that one
      const [{ transactionID: _id, ...copy }] = await (await page.request.get("/api/transaction")).json();
      const created = await page.request.post("/api/transaction", {
        data: { ...copy, transactionDate: copy.transactionDate.slice(0, 10) },
      });
      expect(created.status()).toBe(200);
      const { insertId } = await created.json();
      expect(await serverIDs(page)).toHaveLength(35);
      const response = await page.request.fetch("/api/transaction", { method: "DELETE", data: { id: insertId } });
      expect(response.status()).toBe(200);
      expect(await serverIDs(page)).toHaveLength(34);
    });
  });
});

// Bulk editing: cell ranges, the fill handle, Ctrl+D and paste (desktop only).
// Each test undoes what it did, so the data is as it found it.
test.describe("bulk editing with the fill handle and paste", { tag: "@transactions" }, () => {
  // Tall enough that the page holds all of the rows around the ones used
  test.use({ viewport: { width: 1400, height: 1900 }, permissions: ["clipboard-read", "clipboard-write"] });

  const dataRows = (page) =>
    page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") });
  const cell = (page, id, field) => page.locator(`[role="row"][data-id="${id}"] [data-field="${field}"]`);
  const rowIds = async (page) =>
    (await dataRows(page).evaluateAll((rows) => rows.map((r) => r.getAttribute("data-id")))).map(Number);
  // The IDs of the row named `name` and the `count` rows below it
  async function rowsFrom(page, name, count) {
    const id = Number(await row(page, name).getAttribute("data-id"));
    const ids = await rowIds(page);
    return ids.slice(ids.indexOf(id), ids.indexOf(id) + count + 1);
  }
  const stored = async (page) => (await page.request.get("/api/transaction")).json();
  const storedJson = async (page) => JSON.stringify(await stored(page));
  const undoButton = (page) => page.getByRole("button", { name: "Undo" });
  const redoButton = (page) => page.getByRole("button", { name: "Redo" });
  const alertOf = (page) => page.getByRole("alert");
  const onPatches = (page) => {
    const patches = [];
    page.on("request", (request) => {
      if (request.method() === "PATCH" && new URL(request.url()).pathname === "/api/transaction")
        patches.push(request.postDataJSON());
    });
    return patches;
  };

  // Selects the cells from the first row's `field` to the last row's `lastField`
  async function selectRange(page, firstId, lastId, field, lastField = field) {
    await cell(page, firstId, field).click();
    await cell(page, lastId, lastField).click({ modifiers: ["Shift"] });
  }

  // Drags the fill handle of the cell at (fromId, field) to the cell at (toId, field)
  async function dragFill(page, fromId, field, toId) {
    const from = await cell(page, fromId, field).boundingBox();
    const to = await cell(page, toId, field).boundingBox();
    await page.mouse.move(from.x + from.width - 4, from.y + from.height - 4);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width - 4, (from.y + to.y) / 2, { steps: 4 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
    await page.mouse.up();
  }

  async function paste(page, text) {
    await page.evaluate((value) => navigator.clipboard.writeText(value), text);
    await page.keyboard.press("ControlOrMeta+V");
  }

  // Waits for a fill or paste to be recorded as a history step
  const stepRecorded = (page) => expect(undoButton(page)).toBeEnabled();

  // Undo, then redo, then undo again: each is one step, and the server follows
  async function expectOneUndoStep(page, before, after) {
    await stepRecorded(page);
    await expect.poll(() => storedJson(page)).toBe(after);
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
    await expect(undoButton(page)).toBeDisabled();
    await undoRedo(page, "Redo");
    await expect.poll(() => storedJson(page)).toBe(after);
    await expect(redoButton(page)).toBeDisabled();
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
    await expect(undoButton(page)).toBeDisabled();
  }

  // The stored rows with `field` of the rows `ids` set to `value`
  const withValue = (rows, ids, field, value) =>
    JSON.stringify(rows.map((r) => (ids.includes(r.transactionID) ? { ...r, [field]: value } : r)));

  test("the grid offers a selection range and a fill handle", async ({ page }) => {
    await openTransactions(page, 34);
    const [first, second] = await rowIds(page);
    await cell(page, first, "transactionMemo").click();
    await expect(page.locator(".MuiDataGrid-cell--withFillHandle")).toHaveCount(1);
    await cell(page, second, "transactionMemo").click({ modifiers: ["Shift"] });
    await expect(page.locator(".Mui-selected.MuiDataGrid-cell")).toHaveCount(2);
  });

  // `text` is what the filled cells show (null: a checkbox, nothing to read)
  const FILLS = [
    { column: "date", field: "transactionDate", from: "Mon, Dec 19, 2022", text: "Mon, Dec 19, 2022" },
    { column: "amount", field: "transactionAmt", from: "Mon, Dec 19, 2022", text: "-$42.18" },
    { column: "envelope", field: "categoryID", from: "Mon, Dec 19, 2022", text: "Dining Out" },
    { column: "account", field: "accountID", from: "Fri, Oct 21, 2022", text: "Cash" },
    { column: "vendor", field: "vendorID", from: "Mon, Dec 19, 2022", text: "Lakeside Bistro" },
    { column: "empty vendor", field: "vendorID", from: "Fri, Dec 09, 2022", text: "" },
    { column: "memo", field: "transactionMemo", from: "Mon, Dec 19, 2022", text: "Pending card charge" },
    { column: "empty memo", field: "transactionMemo", from: "Mon, Dec 05, 2022", text: "" },
    { column: "pending flag", field: "transactionPending", from: "Mon, Dec 19, 2022", text: null },
  ];

  for (const { column, field, from, text } of FILLS) {
    test(`Ctrl+D fills the ${column} down as one undo step`, async ({ page }) => {
      await openTransactions(page, 34);
      const patches = onPatches(page);
      const before = await storedJson(page);
      const rows = await stored(page);
      const [source, ...targets] = await rowsFrom(page, from, 2);
      const value = rows.find((r) => r.transactionID === source)[field];
      const changed = targets.filter((id) => rows.find((r) => r.transactionID === id)[field] !== value);
      expect(changed.length, "the test needs rows that change").toBeGreaterThan(0);

      await selectRange(page, source, targets[targets.length - 1], field);
      await page.keyboard.press("ControlOrMeta+D");
      if (text !== null) await expect(cell(page, targets[0], field)).toHaveText(text);
      await expect.poll(() => patches.length).toBe(changed.length);

      await expectOneUndoStep(page, before, withValue(rows, changed, field, value));
    });
  }

  test("a fill into the date column sends a plain date", async ({ page }) => {
    await openTransactions(page, 34);
    const before = await storedJson(page);
    const [source, target] = await rowsFrom(page, "Mon, Dec 19, 2022", 1);
    await selectRange(page, source, target, "transactionDate");
    const patch = waitForApi(page, "PATCH", "transaction");
    await page.keyboard.press("ControlOrMeta+D");
    expect((await patch).request().postDataJSON().transactionDate).toBe("2022-12-19");
    await stepRecorded(page);
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
  });

  test("dragging the fill handle fills several columns down, then undo restores them", async ({ page }) => {
    await openTransactions(page, 34);
    const patches = onPatches(page);
    const before = await storedJson(page);
    const rows = await stored(page);
    const [source, ...targets] = await rowsFrom(page, "Mon, Dec 19, 2022", 3);
    // Envelope to Memo of one row, dragged down three rows
    await selectRange(page, source, source, "categoryID", "transactionMemo");
    await dragFill(page, source, "transactionMemo", targets[2]);
    await expect.poll(() => patches.length).toBe(3);
    for (const id of targets) {
      await expect(cell(page, id, "categoryID")).toHaveText("Dining Out");
      await expect(cell(page, id, "accountID")).toHaveText("Chequing");
      await expect(cell(page, id, "vendorID")).toHaveText("Lakeside Bistro");
      await expect(cell(page, id, "transactionMemo")).toHaveText("Pending card charge");
    }
    const src = rows.find((r) => r.transactionID === source);
    const after = JSON.stringify(
      rows.map((r) =>
        targets.includes(r.transactionID)
          ? {
              ...r,
              categoryID: src.categoryID,
              accountID: src.accountID,
              vendorID: src.vendorID,
              transactionMemo: src.transactionMemo,
            }
          : r,
      ),
    );
    await expectOneUndoStep(page, before, after);
  });

  test("dragging the fill handle up fills the rows above", async ({ page }) => {
    await openTransactions(page, 34);
    const before = await storedJson(page);
    const rows = await stored(page);
    const [top, second, third] = await rowsFrom(page, "Mon, Dec 19, 2022", 2);
    await cell(page, third, "transactionMemo").click();
    await dragFill(page, third, "transactionMemo", top);
    const memo = rows.find((r) => r.transactionID === third).transactionMemo;
    await expect(cell(page, top, "transactionMemo")).toHaveText(memo);
    await expect(cell(page, second, "transactionMemo")).toHaveText(memo);
    await expect.poll(() => storedJson(page)).not.toBe(before);
    await stepRecorded(page);
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
    await expect(undoButton(page)).toBeDisabled();
  });

  test("a fill that changes nothing saves nothing", async ({ page }) => {
    await openTransactions(page, 34);
    const patches = onPatches(page);
    // The two seeded "Move to savings" transfers share memo and envelope
    const ids = (await rowIds(page)).filter(Boolean);
    const transfers = [];
    for (const id of ids)
      if ((await cell(page, id, "transactionMemo").textContent()) === "Move to savings") transfers.push(id);
    expect(transfers).toHaveLength(2);
    for (const field of ["transactionMemo", "categoryID"]) {
      await selectRange(page, transfers[0], transfers[1], field);
      await page.keyboard.press("ControlOrMeta+D");
    }
    await page.waitForTimeout(500);
    expect(patches).toEqual([]);
    await expect(undoButton(page)).toBeDisabled();
    await expect(alertOf(page)).toHaveCount(0);
  });

  test("pasting a spreadsheet's columns fills a block and undoes in one step", async ({ page }) => {
    await openTransactions(page, 34);
    const patches = onPatches(page);
    const before = await storedJson(page);
    const ids = await rowsFrom(page, "Mon, Dec 19, 2022", 2);
    await cell(page, ids[0], "transactionDate").click();
    // Date, amount, envelope, account, vendor, memo, pending of three rows
    await paste(
      page,
      [
        "2022-12-02\t-10.50\tGroceries\tCash\tFreshMart\tpasted one\t1",
        "12/03/2022\t$-1,234.50\tRent\tSavings\tNorthwind Internet\tpasted two\t0",
        "Dec 4, 2022\t(5.00)\trent\tchequing\t\t\tyes",
      ].join("\n"),
    );
    await expect.poll(() => patches.length).toBe(3);
    await expect(cell(page, ids[0], "transactionAmt")).toHaveText("-$10.50");
    await expect(cell(page, ids[1], "transactionAmt")).toHaveText("-$1,234.50");
    await expect(cell(page, ids[2], "transactionAmt")).toHaveText("-$5.00");
    await expect(cell(page, ids[0], "transactionDate")).toHaveText("Fri, Dec 02, 2022");
    await expect(cell(page, ids[1], "transactionDate")).toHaveText("Sat, Dec 03, 2022");
    await expect(cell(page, ids[2], "transactionDate")).toHaveText("Sun, Dec 04, 2022");
    await expect(cell(page, ids[2], "categoryID")).toHaveText("Rent");
    await expect(cell(page, ids[2], "accountID")).toHaveText("Chequing");
    await expect(cell(page, ids[2], "vendorID")).toHaveText("");
    await expect(alertOf(page)).toHaveCount(0);
    expect(patches.map((p) => p.transactionID).sort()).toEqual([...ids].sort());
    const afterRows = await stored(page);
    const pending = afterRows.filter((r) => ids.includes(r.transactionID)).map((r) => r.transactionPending);
    expect(pending.sort()).toEqual([0, 1, 1]);
    await expectOneUndoStep(page, before, JSON.stringify(afterRows));
  });

  test("a value pasted onto a range fills the whole range", async ({ page }) => {
    await openTransactions(page, 34);
    const before = await storedJson(page);
    const ids = await rowsFrom(page, "Mon, Dec 19, 2022", 3);
    await selectRange(page, ids[0], ids[3], "transactionMemo");
    await paste(page, "same memo");
    for (const id of ids) await expect(cell(page, id, "transactionMemo")).toHaveText("same memo");
    await stepRecorded(page);
    await expect.poll(async () => (await stored(page)).filter((r) => r.transactionMemo === "same memo").length).toBe(4);
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
    await expect(undoButton(page)).toBeDisabled();
  });

  test("copying cells and pasting them elsewhere works", async ({ page }) => {
    await openTransactions(page, 34);
    const before = await storedJson(page);
    const [a, b, c, d] = await rowsFrom(page, "Mon, Dec 19, 2022", 3);
    await selectRange(page, a, b, "categoryID", "accountID");
    await page.keyboard.press("ControlOrMeta+C");
    await cell(page, c, "categoryID").click();
    await page.keyboard.press("ControlOrMeta+V");
    await expect(cell(page, c, "categoryID")).toHaveText("Dining Out");
    await expect(cell(page, d, "categoryID")).toHaveText("Groceries");
    await stepRecorded(page);
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
  });

  test.describe("rejected values and failed saves", () => {
    // The failed saves are answered with 500 on purpose
    test.use({ allowedProblems: /500/ });

    test("values that don't apply are listed in one message and the rest still apply", async ({ page }) => {
      await openTransactions(page, 34);
      const patches = onPatches(page);
      const before = await storedJson(page);
      const ids = await rowsFrom(page, "Mon, Dec 19, 2022", 3);
      await cell(page, ids[0], "transactionAmt").click();
      // Amount, envelope and account of four rows, with five bad values
      await paste(
        page,
        ["-1.00\tGroceries\tCash", "0\tNo such envelope\tSavings", "abc\t\tNowhere", "-2.00\tRent\tChequing"].join("\n"),
      );
      await expect(alertOf(page)).toContainText("5 values didn't apply");
      await expect(alertOf(page)).toContainText("Envelope not found (1)");
      await expect(alertOf(page)).toContainText("Envelope is required (1)");
      await expect(alertOf(page)).toContainText("Account not found (1)");
      await expect(alertOf(page)).toContainText("Amount can't be 0 (1)");
      await expect(alertOf(page)).toContainText("Amount is not a number (1)");
      await expect(cell(page, ids[0], "categoryID")).toHaveText("Groceries");
      await expect(cell(page, ids[1], "accountID")).toHaveText("Savings");
      await expect(cell(page, ids[3], "categoryID")).toHaveText("Rent");
      await expect.poll(() => patches.length).toBe(3);
      // The rows that applied are one step
      await stepRecorded(page);
      await undoRedo(page, "Undo");
      await expect.poll(() => storedJson(page)).toBe(before);
      await expect(undoButton(page)).toBeDisabled();
    });

    test("a date the grid can't read is reported", async ({ page }) => {
      await openTransactions(page, 34);
      const before = await storedJson(page);
      const ids = await rowsFrom(page, "Mon, Dec 19, 2022", 1);
      await cell(page, ids[0], "transactionDate").click();
      await paste(page, "not a date\n2022-12-31");
      await expect(alertOf(page)).toContainText("1 value didn't apply: Date is not a date (1)");
      await expect(cell(page, ids[1], "transactionDate")).toHaveText("Sat, Dec 31, 2022");
      await stepRecorded(page);
      await undoRedo(page, "Undo");
      await expect.poll(() => storedJson(page)).toBe(before);
    });

    test("a row that fails to save is reported; the others are saved and one undo restores them", async ({ page }) => {
      await openTransactions(page, 34);
      const before = await storedJson(page);
      const ids = await rowsFrom(page, "Mon, Dec 19, 2022", 3);
      let patchCount = 0;
      await page.route("**/api/transaction", (route) => {
        if (route.request().method() === "PATCH" && ++patchCount === 2)
          return route.fulfill({ status: 500, json: { error: "disk full" } });
        return route.continue();
      });
      await selectRange(page, ids[0], ids[3], "transactionMemo");
      await paste(page, "bulk");
      await expect(alertOf(page)).toContainText("1 row not saved: 500: disk full (1)");
      await stepRecorded(page);
      await expect.poll(async () => (await stored(page)).filter((r) => r.transactionMemo === "bulk").length).toBe(3);
      await undoRedo(page, "Undo");
      await expect.poll(() => storedJson(page)).toBe(before);
      await expect(undoButton(page)).toBeDisabled();
    });

    test("pasted rows that don't fit on the page are reported", { tag: "@limits" }, async ({ page }) => {
      await page.setViewportSize({ width: 1400, height: 700 });
      await openTransactions(page, 34);
      const before = await storedJson(page);
      const ids = await rowIds(page);
      const lines = Array.from({ length: ids.length + 5 }, (_, i) => `line ${i}`);
      await cell(page, ids[0], "transactionMemo").click();
      expect(await countedLimit(page, () => paste(page, lines.join("\n")))).toEqual({
        limit: "Pasting: more rows than fit on the page",
      });
      await expect(alertOf(page)).toContainText(
        `Only ${ids.length} of ${lines.length} pasted rows fit on this page; the rest were skipped.`,
      );
      await stepRecorded(page);
      await undoRedo(page, "Undo");
      await expect.poll(() => storedJson(page)).toBe(before);
    });
  });

  test("with a filter on, a fill only reaches the rows that are shown", async ({ page }) => {
    await openTransactions(page, 34);
    const before = await storedJson(page);
    const rows = await stored(page);
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("textbox", { name: "Search transactions" }).fill("Weekly shop");
    await expect(page.getByText(/1–6 of 6$/)).toBeVisible();
    const shown = await rowIds(page);
    expect(shown).toHaveLength(6);
    await selectRange(page, shown[0], shown[2], "transactionAmt");
    await page.keyboard.press("ControlOrMeta+D");
    const amount = rows.find((r) => r.transactionID === shown[0]).transactionAmt;
    await expectOneUndoStep(page, before, withValue(rows, shown.slice(1, 3), "transactionAmt", amount));
  });

  test("sorted by amount, a fill follows the order on screen", async ({ page }) => {
    await openTransactions(page, 34);
    const before = await storedJson(page);
    await page.getByRole("columnheader", { name: "Amount" }).click();
    const sorted = await rowIds(page);
    await selectRange(page, sorted[0], sorted[2], "transactionMemo");
    await page.keyboard.press("ControlOrMeta+D");
    // Read the rows again each time: the fill's saves may still be running
    await expect
      .poll(async () => {
        const rows = await stored(page);
        const memo = (id) => rows.find((r) => r.transactionID === id).transactionMemo;
        return memo(sorted[1]) === memo(sorted[0]) && memo(sorted[2]) === memo(sorted[0]);
      })
      .toBe(true);
    await stepRecorded(page);
    await undoRedo(page, "Undo");
    await expect.poll(() => storedJson(page)).toBe(before);
  });

  test.describe("with the rest of the grid", () => {
    test("double-clicking a cell still edits the row", async ({ page }) => {
      await openTransactions(page, 34);
      const before = await storedJson(page);
      const [a, b] = await rowsFrom(page, "Mon, Dec 19, 2022", 1);
      await cell(page, a, "transactionMemo").dblclick();
      for (const field of ["transactionDate", "transactionAmt", "categoryID", "accountID", "vendorID", "transactionMemo"])
        await expect(cell(page, a, field).locator("input").first()).toBeVisible();
      await page.keyboard.type("!");
      const saved = waitForApi(page, "PATCH", "transaction");
      // Clicking another row ends the edit and saves
      await cell(page, b, "transactionMemo").click();
      await saved;
      await expect(cell(page, a, "transactionMemo")).toHaveText("Pending card charge!");
      await undoRedo(page, "Undo");
      await expect.poll(() => storedJson(page)).toBe(before);
    });

    test("Ctrl+D from a row being edited saves the edit, then fills the next row from the stored value", async ({ page }) => {
      await openTransactions(page, 34);
      const before = await storedJson(page);
      const [a, b] = await rowsFrom(page, "Mon, Dec 19, 2022", 1);
      await cell(page, a, "transactionMemo").dblclick();
      await page.keyboard.type("!");
      await page.keyboard.press("ControlOrMeta+D");
      await expect(cell(page, a, "transactionMemo")).toHaveText("Pending card charge!");
      await expect(cell(page, b, "transactionMemo")).toHaveText("Pending card charge");
      await expect
        .poll(async () => (await stored(page)).find((r) => r.transactionID === b).transactionMemo)
        .toBe("Pending card charge");
      // Two steps: the edit, then the fill
      await undoRedo(page, "Undo");
      await undoRedo(page, "Undo");
      await expect.poll(() => storedJson(page)).toBe(before);
      await expect(undoButton(page)).toBeDisabled();
    });

    test("a paste onto a row held at the top of the table is refused with a message", async ({ page }) => {
      await openTransactions(page, 34);
      const patches = onPatches(page);
      await page.getByRole("button", { name: /1 pending/ }).click();
      await expect(page.getByText(/of 33$/)).toBeVisible();
      await cell(page, 31, "transactionMemo").click();
      await paste(page, "pasted at the top");
      await expect(alertOf(page)).toContainText("doesn't take a paste");
      expect(patches).toEqual([]);
    });

    test("checked rows don't take a paste: it is refused with a message", async ({ page }) => {
      await openTransactions(page, 34);
      const patches = onPatches(page);
      const [a, b, c] = await rowsFrom(page, "Mon, Dec 19, 2022", 2);
      await dataRows(page).nth(2).getByRole("checkbox", { name: "Select row" }).check();
      await cell(page, a, "transactionMemo").click();
      await paste(page, "one\ntwo\nthree");
      await expect(alertOf(page)).toContainText("Rows are checked, so the paste was cancelled");
      await page.waitForTimeout(300);
      expect(patches).toEqual([]);
      await expect(cell(page, b, "transactionMemo")).not.toHaveText("two");
      // A paste onto a range doesn't mind checked rows
      await selectRange(page, a, c, "transactionMemo");
      await paste(page, "ranged");
      await expect(cell(page, c, "transactionMemo")).toHaveText("ranged");
      await stepRecorded(page);
      await undoRedo(page, "Undo");
    });

    test("Delete with rows checked still opens the delete dialog, with a cell range selected", async ({ page }) => {
      await openTransactions(page, 34);
      const [a, , c] = await rowsFrom(page, "Mon, Dec 19, 2022", 2);
      await dataRows(page).nth(4).getByRole("checkbox", { name: "Select row" }).check();
      await selectRange(page, a, c, "transactionMemo");
      await page.keyboard.press("Delete");
      await expect(page.getByRole("dialog", { name: "Delete 1 transaction?" })).toBeVisible();
      await page.getByRole("button", { name: "Cancel" }).click();
      await expect(page.getByText(/of 34$/)).toBeVisible();
    });

    test("Delete on a cell range with nothing checked keeps its usual meaning: edit the focused cell", async ({ page }) => {
      await openTransactions(page, 34);
      const before = await storedJson(page);
      const [a, b] = await rowsFrom(page, "Mon, Dec 19, 2022", 1);
      await selectRange(page, a, b, "transactionMemo");
      await page.keyboard.press("Delete");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.locator('[data-field="transactionMemo"] input')).toHaveValue("");
      await page.keyboard.press("Escape");
      await expect(undoButton(page)).toBeDisabled();
      expect(await storedJson(page)).toBe(before);
    });
  });

  test.describe("on a touch screen", () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 1100, height: 1200 } });

    test("there is no cell selection or fill handle", async ({ page }) => {
      await openTransactions(page, 34);
      const [first, second] = await rowIds(page);
      await cell(page, first, "transactionMemo").click();
      await cell(page, second, "transactionMemo").click({ modifiers: ["Shift"] });
      await expect(page.locator(".MuiDataGrid-cell--withFillHandle")).toHaveCount(0);
      await expect(page.locator(".Mui-selected.MuiDataGrid-cell")).toHaveCount(0);
    });
  });
});

// Undo and redo on the Envelope Transfer grid. They run before "Got Paid", so
// the seeded 25 transfers are there, and each leaves the data as it found it.
test.describe("Envelope Transfer undo and redo", { tag: "@envelope-transfer" }, () => {

  // The seeded Dec 1 transfer to Emergency Fund, the first row of the grid
  const transferRow = (page) => page.locator('[role="row"][data-id="24"]');
  const ORIGINAL = "Thu, Dec 01, 2022$50.00Available to BudgetEmergency FundAuto Transfer 1";
  // The first cell is the selection checkbox
  const rowText = async (locator) => (await locator.getByRole("gridcell").allTextContents()).slice(1, 6).join("");
  const storedTransfers = async (page) => getJson(page, "envelope-transfer");
  const storedTransfer = async (page, id) =>
    (await storedTransfers(page)).find((transfer) => transfer.catTranID === id);

  async function openTransfers(page, count) {
    await page.goto("/envelope-transfer");
    await expect(page.getByText(new RegExp(`of ${count}$`))).toBeVisible();
  }

  // Clicking another row ends row editing and saves
  async function saveTransfer(page, method = "PATCH") {
    const saved = waitForApi(page, method, "envelope-transfer");
    await page.locator('[role="row"][data-id="23"]').getByRole("gridcell").nth(1).click();
    await saved;
  }

  async function undoRedoTransfer(page, how, method = "PATCH") {
    const saved = waitForApi(page, method, "envelope-transfer");
    await page.getByRole("button", { name: how }).click();
    await saved;
  }

  async function deleteTransfer(page, locator) {
    await locator.getByRole("button", { name: "more" }).click();
    const deleted = waitForApi(page, "DELETE", "envelope-transfer");
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await deleted;
  }

  test("undo and redo cover every field of an edited transfer", async ({ page }) => {
    await openTransfers(page, 25);
    const transfer = transferRow(page);
    await expect.poll(() => rowText(transfer)).toBe(ORIGINAL);
    const before = await storedTransfer(page, 24);

    await transfer.getByRole("gridcell").nth(5).dblclick();
    await transfer.getByRole("spinbutton", { name: "Day" }).click();
    await page.keyboard.type("15");
    await transfer.getByRole("textbox", { name: "Amount" }).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("75");
    await transfer.getByRole("combobox", { name: "Envelope" }).first().fill("Groc");
    await page.getByRole("option", { name: "Groceries", exact: true }).click();
    await transfer.getByRole("combobox", { name: "Envelope" }).last().fill("Vaca");
    await page.getByRole("option", { name: "Vacation", exact: true }).click();
    await transfer.getByRole("gridcell").nth(5).getByRole("textbox").fill("Edited memo");
    await saveTransfer(page);
    const edited = "Thu, Dec 15, 2022$75.00GroceriesVacationEdited memo";
    await expect.poll(() => rowText(transfer)).toBe(edited);
    const afterEdit = await storedTransfer(page, 24);
    expect(afterEdit).toMatchObject({ catTranAmt: 75, fromCategoryID: 5, toCategoryID: 7, catTranMemo: "Edited memo" });

    await undoRedoTransfer(page, "Undo");
    await expect.poll(() => rowText(transfer)).toBe(ORIGINAL);
    expect(await storedTransfer(page, 24)).toEqual(before);

    await undoRedoTransfer(page, "Redo");
    await expect.poll(() => rowText(transfer)).toBe(edited);
    expect(await storedTransfer(page, 24)).toEqual(afterEdit);

    await undoRedoTransfer(page, "Undo");
    await expect.poll(() => rowText(transfer)).toBe(ORIGINAL);
    await page.reload();
    await expect.poll(() => rowText(transferRow(page))).toBe(ORIGINAL);
    expect(await storedTransfer(page, 24)).toEqual(before);
  });

  test("a transfer edit is undone from the Dashboard, with a message", async ({ page }) => {
    await openTransfers(page, 25);
    const before = await storedTransfer(page, 24);

    await transferRow(page).getByRole("gridcell").nth(5).dblclick();
    await transferRow(page).getByRole("gridcell").nth(5).getByRole("textbox").fill("Edited from afar");
    await saveTransfer(page);
    expect((await storedTransfer(page, 24)).catTranMemo).toBe("Edited from afar");

    await page.getByRole("link", { name: "Dashboard", exact: true }).click();
    await expect(page).not.toHaveURL(/envelope-transfer/);
    await undoRedoTransfer(page, "Undo");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit transfer");
    await expect(page).not.toHaveURL(/envelope-transfer/);
    expect(await storedTransfer(page, 24)).toEqual(before);
  });

  test("the Extra checkbox is saved and undone like any other field", async ({ page }) => {
    await openTransfers(page, 25);
    const transfer = transferRow(page);
    const extraCell = transfer.locator('[data-field="catTranExtra"]');
    expect((await storedTransfer(page, 24)).catTranExtra).toBe(0);

    await transfer.getByRole("gridcell").nth(5).dblclick();
    await transfer.getByRole("checkbox").last().check();
    await saveTransfer(page);
    expect((await storedTransfer(page, 24)).catTranExtra).toBe(1);
    await expect(extraCell.locator("svg")).toHaveAttribute("data-value", "true");

    await undoRedoTransfer(page, "Undo");
    expect((await storedTransfer(page, 24)).catTranExtra).toBe(0);
    await expect(extraCell.locator("svg")).toHaveAttribute("data-value", "false");

    await undoRedoTransfer(page, "Redo");
    expect((await storedTransfer(page, 24)).catTranExtra).toBe(1);
    await expect(extraCell.locator("svg")).toHaveAttribute("data-value", "true");

    await undoRedoTransfer(page, "Undo");
    expect((await storedTransfer(page, 24)).catTranExtra).toBe(0);
    await page.reload();
    await expect.poll(() => rowText(transferRow(page))).toBe(ORIGINAL);
  });

  test("undo and redo of an added transfer", async ({ page }) => {
    await openTransfers(page, 25);
    await page.getByRole("button", { name: "Add row" }).click();
    const newRow = page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
    await newRow.getByRole("textbox", { name: "Amount" }).click();
    await page.keyboard.type("12.5");
    await newRow.getByRole("combobox", { name: "Envelope" }).last().fill("Vaca");
    await page.getByRole("option", { name: "Vacation", exact: true }).click();
    await newRow.getByRole("gridcell").nth(5).getByRole("textbox").fill("Undo me");
    const created = waitForApi(page, "POST", "envelope-transfer");
    await page.locator('[role="row"][data-id="24"]').getByRole("gridcell").nth(1).click();
    await created;
    await expect(page.getByText(/of 26$/)).toBeVisible();
    const added = page.getByRole("row", { name: /Undo me/ });
    await expect(added).toHaveCount(1);
    const addedID = (await storedTransfers(page)).find((transfer) => transfer.catTranMemo === "Undo me").catTranID;

    await undoRedoTransfer(page, "Undo", "DELETE");
    await expect(page.getByText(/of 25$/)).toBeVisible();
    await expect(added).toHaveCount(0);
    expect(await storedTransfer(page, addedID)).toBeUndefined();

    // Redo creates it again with the same ID
    await undoRedoTransfer(page, "Redo", "POST");
    await expect(page.getByText(/of 26$/)).toBeVisible();
    await expect(added).toHaveCount(1);
    expect(await storedTransfer(page, addedID)).toMatchObject({
      catTranAmt: 12.5,
      toCategoryID: 7,
      catTranMemo: "Undo me",
    });
    await page.reload();
    await expect(page.getByText(/of 26$/)).toBeVisible();

    // Delete it again for the tests that follow
    await deleteTransfer(page, added);
    await expect(page.getByText(/of 25$/)).toBeVisible();
  });

  test("undo of a deleted transfer brings it back with its ID and redo deletes it again", async ({ page }) => {
    await openTransfers(page, 25);
    const transfer = transferRow(page);
    const before = await storedTransfer(page, 24);

    await deleteTransfer(page, transfer);
    await expect(transfer).toHaveCount(0);
    await expect(page.getByText(/of 24$/)).toBeVisible();

    await undoRedoTransfer(page, "Undo", "POST");
    await expect(page.getByText(/of 25$/)).toBeVisible();
    await expect.poll(() => rowText(transfer)).toBe(ORIGINAL);
    expect(await storedTransfer(page, 24)).toEqual(before);

    await undoRedoTransfer(page, "Redo", "DELETE");
    await expect(transfer).toHaveCount(0);
    expect(await storedTransfer(page, 24)).toBeUndefined();

    await undoRedoTransfer(page, "Undo", "POST");
    await expect.poll(() => rowText(transfer)).toBe(ORIGINAL);
    await page.reload();
    await expect(page.getByText(/of 25$/)).toBeVisible();
    await expect.poll(() => rowText(transferRow(page))).toBe(ORIGINAL);
    expect(await storedTransfer(page, 24)).toEqual(before);
  });

  test("selected transfers are deleted in one request and one undo brings them back", async ({ page }) => {
    await openTransfers(page, 25);
    const before = await storedTransfers(page);
    const rows = page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") });
    const ids = [];
    for (const i of [0, 1]) {
      ids.push(Number(await rows.nth(i).getAttribute("data-id")));
      await rows.nth(i).getByRole("checkbox", { name: "Select row" }).check();
    }
    await page.getByRole("button", { name: "Delete selected (2)" }).click();
    await expect(page.getByRole("dialog", { name: "Delete 2 transfers?" })).toBeVisible();
    const request = page.waitForRequest(
      (r) => r.method() === "DELETE" && new URL(r.url()).pathname === "/api/envelope-transfer",
    );
    const deleted = waitForApi(page, "DELETE", "envelope-transfer");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    expect((await request).postDataJSON()).toEqual({ ids });
    await deleted;
    await expect(page.getByText(/of 23$/)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Delete selected/ })).toHaveCount(0);
    expect((await storedTransfers(page)).map((t) => t.catTranID)).not.toEqual(expect.arrayContaining(ids));

    await undoRedoTransfer(page, "Undo", "POST");
    await expect(page.getByText(/of 25$/)).toBeVisible();
    expect(await storedTransfers(page)).toEqual(before);

    // Redo deletes both again in one request; the Delete key works here too
    const redoRequest = page.waitForRequest(
      (r) => r.method() === "DELETE" && new URL(r.url()).pathname === "/api/envelope-transfer",
    );
    await undoRedoTransfer(page, "Redo", "DELETE");
    expect((await redoRequest).postDataJSON()).toEqual({ ids });
    await expect(page.getByText(/of 23$/)).toBeVisible();
    await undoRedoTransfer(page, "Undo", "POST");
    await expect(page.getByText(/of 25$/)).toBeVisible();
    await rows.nth(0).getByRole("checkbox", { name: "Select row" }).check();
    await rows.nth(2).getByRole("gridcell").nth(1).click();
    await page.keyboard.press("Delete");
    await expect(page.getByRole("dialog", { name: "Delete 1 transfer?" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();

    await page.reload();
    await expect(page.getByText(/of 25$/)).toBeVisible();
    expect(await storedTransfers(page)).toEqual(before);
  });

  test.describe("the bulk delete API", () => {
    // These requests are refused with 400 on purpose
    test.use({ allowedProblems: /HTTP 400/ });

    test("refuses an unknown ID without deleting anything, and invalid lists", async ({ page }) => {
      await openTransfers(page, 25);
      const known = (await storedTransfers(page)).map((t) => t.catTranID);
      const del = (data) => page.request.fetch("/api/envelope-transfer", { method: "DELETE", data });
      const unknown = await del({ ids: [known[0], 999999] });
      expect(unknown.status()).toBe(400);
      expect(await unknown.text()).toContain("Category Transfer not found.");
      for (const ids of [[], [known[0], known[0]], [known[0], "x"]]) {
        expect((await del({ ids })).status(), JSON.stringify(ids)).toBe(400);
      }
      expect(await storedTransfers(page)).toHaveLength(25);
    });
  });
});

// Got Paid returns the transfers it created (they reach other sessions as
// insert events) and is one undo step. The next test checks what was saved.
test("Got Paid shows the new transfers without reloading", { tag: "@envelope-transfer" }, async ({ page, browser }) => {
  const [{ context, observer }] = await Promise.all([
    openObserver(browser, {
      reloadAfterSignIn: false,
      path: "/envelope-transfer",
      ready: (view) => expect(view.getByText(/of 25$/)).toBeVisible(),
    }),
    (async () => {
      await page.goto("/envelope-transfer");
      await expect(page.getByText(/of 25$/)).toBeVisible();
    })(),
  ]);

  // A transfer added in the grid keeps its temporary grid ID, so Got Paid must
  // not add it a second time. Transfers marked Extra don't count towards the
  // auto transfer amounts.
  await page.getByRole("button", { name: "Add row" }).click();
  const newRow = page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
  await newRow.getByRole("textbox", { name: "Amount" }).click();
  await page.keyboard.type("5");
  await newRow.getByRole("combobox", { name: "Envelope" }).last().fill("Vaca");
  await page.getByRole("option", { name: "Vacation", exact: true }).click();
  await newRow.getByRole("gridcell").nth(5).getByRole("textbox").fill("Five extra");
  await newRow.getByRole("checkbox").last().check();
  const created = waitForApi(page, "POST", "envelope-transfer");
  await page.locator('[role="row"][data-id="24"]').getByRole("gridcell").nth(1).click();
  await created;
  await expect(page.getByText(/of 26$/)).toBeVisible();
  await expect(observer.getByText(/of 26$/)).toBeVisible();

  const gotPaid = page.getByRole("button", { name: "Got Paid" });
  const balances = async (view) => ({
    available: await sidebarItem(view, "Available to Budget").textContent(),
    rent: await sidebarItem(view, "Rent").textContent(),
  });
  const storedIDs = async () => (await getJson(page, "envelope-transfer")).map((transfer) => transfer.catTranID).sort();
  await expect(gotPaid).toHaveAccessibleDescription(/^Requires \$/);
  // (the $5 Extra transfer has reached the sidebar)
  await expect(sidebarItem(page, "Available to Budget")).toContainText("$20,395.00");
  const balancesBefore = await balances(page);
  const idsBefore = await storedIDs();

  await gotPaid.click();
  await expect(gotPaid).toHaveAccessibleDescription("No transfers to make");
  await expect(page.getByText(/of 32$/)).toBeVisible();
  // Available to Budget covered it, so nothing was asked
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The other session gets the transfers from the events, no reload
  await expect(observer.getByText(/of 32$/)).toBeVisible();
  await expect(row(observer, "Tue, Dec 20, 2022 \\$600\\.00 Available to Budget Rent Auto Transfer 2")).toBeVisible();
  // The new transfers are on the first page, above the older ones, in this
  // session and in the other (not appended to the last page)
  for (const view of [page, observer]) {
    const dataRows = view.getByRole("row").filter({ has: view.getByRole("gridcell") });
    await expect(dataRows.nth(0)).toContainText("Tue, Dec 20, 2022");
    await expect(dataRows.nth(0)).toContainText("Auto Transfer 2");
    await expect(dataRows.nth(1)).toContainText("Auto Transfer 2");
  }
  const balancesAfter = await balances(page);
  expect(balancesAfter).not.toEqual(balancesBefore);
  const idsAfter = await storedIDs();
  expect(idsAfter).toHaveLength(32);

  // One undo removes all of Got Paid's transfers, and the tooltip offers the amount again
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(/of 26$/)).toBeVisible();
  await expect(observer.getByText(/of 26$/)).toBeVisible();
  await expect(gotPaid).toHaveAccessibleDescription(/^Requires \$/);
  await expect.poll(() => balances(page)).toEqual(balancesBefore);
  expect(await storedIDs()).toEqual(idsBefore);

  // Redo brings them back with the same IDs
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(page.getByText(/of 32$/)).toBeVisible();
  await expect(observer.getByText(/of 32$/)).toBeVisible();
  await expect(gotPaid).toHaveAccessibleDescription("No transfers to make");
  await expect.poll(() => balances(page)).toEqual(balancesAfter);
  expect(await storedIDs()).toEqual(idsAfter);
  // (the seed has an older Extra transfer too)
  const extra = page
    .getByRole("row")
    .filter({ has: page.getByRole("gridcell", { name: "$5.00", exact: true }) })
    .filter({ has: page.getByRole("gridcell", { name: "Five extra", exact: true }) });
  await expect(extra).toHaveCount(1);

  // Remove it again for the next test
  await extra.getByRole("button", { name: "more" }).click();
  const deleted = waitForApi(page, "DELETE", "envelope-transfer");
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleted;
  await expect(page.getByText(/of 31$/)).toBeVisible();
  await expect(observer.getByText(/of 31$/)).toBeVisible();
  await context.close();
});

test("Got Paid made the month's second auto transfer", { tag: "@envelope-transfer" }, async ({ page }) => {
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

// Got Paid's rules, through the API. "Today" is 2022-12-20 and December's two
// auto transfers have run, so no paycheques are left this month. The test
// creates its own envelopes and removes everything it made.
test.describe("Got Paid rules", { tag: "@envelope-transfer" }, () => {
  const send = async (page, method, path, data) => {
    const response = await page.request.fetch(`/api/${path}`, { method, data });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
    return response.json();
  };
  const preview = (page, date) => getJson(page, `envelope-transfer/autoTransfer?date=${date}`);
  const gotPaid = (page, date) => send(page, "POST", "envelope-transfer/autoTransfer", { date });
  // { envelopeID: amount }
  const amounts = (transfers) => Object.fromEntries(transfers.map((t) => [t.toCategoryID, t.catTranAmt]));
  const envelope = async (page, categoryName, categoryBudget, extra = {}) =>
    (await send(page, "POST", "category", { categoryName, categoryBudget, catGroupID: 4, timeOpID: 2, ...extra }))
      .insertId;
  const transfer = async (page, from, to, catTranAmt, extra = {}) =>
    (
      await send(page, "POST", "envelope-transfer", {
        catTranDate: "2022-12-05",
        catTranAmt,
        fromCategoryID: from,
        toCategoryID: to,
        catTranMemo: "GP setup",
        ...extra,
      })
    ).insertId;

  test("sends shortfalls only, once paycheques run out and across months", async ({ page }) => {
    const transferIDs = [];
    const envelopeIDs = [];
    const rent = 3;
    try {
      const make = async (...args) => {
        const id = await envelope(page, ...args);
        envelopeIDs.push(id);
        return id;
      };
      const move = async (...args) => {
        transferIDs.push(await transfer(page, ...args));
      };
      const yearly = await make("GP Yearly", 1200, { timeOpID: 1 });
      const hidden = await make("GP Hidden", 50, { categoryHidden: true });
      const deleted = await make("GP Deleted", 50, { categoryDeleted: true });
      const movedOut = await make("GP Out", 100);
      const over = await make("GP Over", 50);
      const extra = await make("GP Extra", 100);
      const odd = await make("GP Odd", 100.01);
      // GP Out: $100 in, $30 out this month, so $70 net and $30 short
      await move(1, movedOut, 100);
      await move(movedOut, rent, 30);
      // GP Over: already $30 over budget
      await move(1, over, 80);
      // GP Extra: its $100 is Extra, so it doesn't count and it is still $100 short
      await move(1, extra, 100, { catTranExtra: true });

      // No paycheques left: each short envelope gets its whole shortfall, in
      // the user's date. The yearly budget counts as $100 a month; the full,
      // over-budget, hidden and deleted envelopes get nothing.
      const december = await preview(page, "2022-12-20");
      expect(amounts(december)).toEqual({ [yearly]: 100, [movedOut]: 30, [extra]: 100, [odd]: 100.01 });
      for (const t of december) {
        expect(t).toMatchObject({ catTranDate: "2022-12-20", fromCategoryID: 1, catTranMemo: "Auto Transfer 3" });
      }
      expect(Object.keys(amounts(december))).not.toContain(String(hidden));
      expect(Object.keys(amounts(december))).not.toContain(String(deleted));
      expect(Object.keys(amounts(december))).not.toContain(String(over));
      // The same month on its last day
      expect(amounts(await preview(page, "2022-12-31"))).toEqual(amounts(december));

      const clicked = await gotPaid(page, "2022-12-20");
      transferIDs.push(...clicked.map((t) => t.catTranID));
      expect(amounts(clicked)).toEqual(amounts(december));
      // Another click: every envelope is full or over, so nothing is sent
      expect(await gotPaid(page, "2022-12-20")).toEqual([]);
      expect(await preview(page, "2022-12-20")).toEqual([]);

      // January starts a new month: two paycheques, so half of each monthly
      // amount, and the first click is Auto Transfer 1
      const january = await preview(page, "2023-01-10");
      const first = amounts(january);
      expect(first).toMatchObject({ [rent]: 600, [yearly]: 50, [movedOut]: 50, [over]: 25, [extra]: 50, [odd]: 50.01 });
      expect(Object.keys(first)).not.toContain(String(hidden));
      expect(Object.keys(first)).not.toContain(String(deleted));
      for (const t of january) {
        expect(t).toMatchObject({ catTranDate: "2023-01-10", catTranMemo: "Auto Transfer 1" });
      }
      const firstClick = await gotPaid(page, "2023-01-10");
      transferIDs.push(...firstClick.map((t) => t.catTranID));
      expect(amounts(firstClick)).toEqual(first);
      // The second takes the remainder, so the month's total is exact
      const secondClick = await gotPaid(page, "2023-01-10");
      transferIDs.push(...secondClick.map((t) => t.catTranID));
      expect(secondClick.every((t) => t.catTranMemo === "Auto Transfer 2")).toBe(true);
      expect(amounts(secondClick)[odd]).toBe(50);
      expect(amounts(secondClick)[rent]).toBe(600);
      expect(amounts(secondClick)[over]).toBe(25);
      // A third click sends nothing to the full envelopes
      expect(await gotPaid(page, "2023-01-10")).toEqual([]);
      // The rows are in the list with the date that was sent
      const stored = await getJson(page, "envelope-transfer");
      const oddJanuary = stored.filter((t) => t.toCategoryID === odd && t.catTranDate === "2023-01-10");
      expect(oddJanuary.map((t) => t.catTranAmt)).toEqual([50, 50.01]);
      expect(oddJanuary.every((t) => t.catTranExtra === 0)).toBe(true);
    } finally {
      for (const id of transferIDs) await page.request.fetch("/api/envelope-transfer", { method: "DELETE", data: { id } });
      for (const id of envelopeIDs) await page.request.fetch("/api/category", { method: "DELETE", data: { id } });
    }
    expect(await getJson(page, "envelope-transfer")).toHaveLength(31);
    expect(await preview(page, "2022-12-20")).toEqual([]);
  });

  test("catches up after a payday that passed without a click", async ({ page }) => {
    const rent = 3; // $1,200 a month
    const setPayDate = (payDate) => send(page, "PATCH", "category", { categoryID: 1, payDate });
    try {
      // Not tracked: always the first of two
      expect(amounts(await preview(page, "2023-01-27"))[rent]).toBe(600);
      // Paid on January 13 and 27, February 10 and 24, March 10 and 24, ... June 2, 16 and 30
      await setPayDate("2023-01-13");
      expect(amounts(await preview(page, "2023-01-13"))[rent]).toBe(600);
      expect(amounts(await preview(page, "2023-01-26"))[rent]).toBe(600);
      expect(amounts(await preview(page, "2023-01-27"))[rent]).toBe(1200);
      expect(amounts(await preview(page, "2023-02-10"))[rent]).toBe(600);
      expect(amounts(await preview(page, "2023-06-30"))[rent]).toBe(1200);
      // The first payday that is tracked: the ones before it aren't missed
      await setPayDate("2023-01-27");
      expect(amounts(await preview(page, "2023-01-27"))[rent]).toBe(600);
    } finally {
      await setPayDate(null);
    }
  });

  test("asks before sending more than Available to Budget has, and the button waits for the click to finish", async ({
    page,
  }) => {
    const envelopeID = await envelope(page, "GP Big", 100000);
    let createdIDs = [];
    try {
      await page.goto("/envelope-transfer");
      await expect(page.getByText(/of 31$/)).toBeVisible();
      const gotPaidButton = page.getByRole("button", { name: "Got Paid" });
      await expect(gotPaidButton).toHaveAccessibleDescription(/^Requires \$100,000\.00 in Available to Budget$/);
      await expect(sidebarItem(page, "Available to Budget")).toContainText("$19,350.00");

      // Cancel makes no transfers
      await gotPaidButton.click();
      const dialog = page.getByRole("dialog", { name: "Available to Budget is short" });
      await expect(dialog).toContainText(
        "Available to Budget has $19,350.00; Got Paid needs $100,000.00. Transfer anyway?",
      );
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText(/of 31$/)).toBeVisible();
      expect((await getJson(page, "envelope-transfer")).length).toBe(31);

      // Transfer anyway: the click sends the user's date, and the button is
      // disabled until it is done, so a second click can't send a second one
      const posts = [];
      await page.route("**/api/envelope-transfer/autoTransfer", async (route) => {
        if (route.request().method() === "POST") {
          posts.push(route.request().postDataJSON());
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
        await route.continue();
      });
      await gotPaidButton.click();
      await dialog.getByRole("button", { name: "Transfer anyway" }).click();
      await expect(gotPaidButton).toBeDisabled();
      await gotPaidButton.click({ force: true });
      await expect(page.getByText(/of 32$/)).toBeVisible();
      await expect(gotPaidButton).toBeEnabled();
      expect(posts).toEqual([{ date: "2022-12-20" }]);
      const newRow = row(page, "Tue, Dec 20, 2022 \\$100,000\\.00 Available to Budget GP Big Auto Transfer 3");
      await expect(newRow).toBeVisible();
      createdIDs = (await getJson(page, "envelope-transfer"))
        .filter((t) => t.toCategoryID === envelopeID)
        .map((t) => t.catTranID);
      expect(createdIDs).toHaveLength(1);

      // Undo removes it
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(page.getByText(/of 31$/)).toBeVisible();
      createdIDs = [];
      await expect(gotPaidButton).toHaveAccessibleDescription(/^Requires \$100,000\.00/);
    } finally {
      for (const id of createdIDs) await page.request.fetch("/api/envelope-transfer", { method: "DELETE", data: { id } });
      await page.request.fetch("/api/category", { method: "DELETE", data: { id: envelopeID } });
    }
    expect(await getJson(page, "envelope-transfer")).toHaveLength(31);
  });
});

// A figure from the row above the net worth chart
const figure = (page, name) => page.getByRole("group", { name, exact: true });
// The chart legend is the only list on the page
const legendItems = (page) => page.getByRole("main").getByRole("list").getByRole("listitem");
const toolbarButton = (page, name) => page.getByRole("toolbar").getByRole("button", { name });
const newEntryRow = (page) =>
  page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first();

async function openNetWorth(page, path = "/networth") {
  await page.goto(path);
  await expect(page.getByRole("grid")).toBeVisible();
}

async function getJson(page, path) {
  const response = await page.request.get(`/api/${path}`);
  expect(response.ok()).toBe(true);
  return response.json();
}

// The amounts the API holds for an item's entries, oldest first. Entries are
// signed: an asset's are 0 or more and a liability's 0 or less.
async function storedAmounts(page, itemName) {
  const [items, entries] = await Promise.all([getJson(page, "networth/category"), getJson(page, "networth")]);
  const { netWorthCatID } = items.find((item) => item.netWorthCatName === itemName);
  return entries
    .filter((entry) => entry.netWorthCatID === netWorthCatID)
    .sort((a, b) => a.netWorthDate.localeCompare(b.netWorthDate) || a.netWorthID - b.netWorthID)
    .map((entry) => entry.netWorthAmt);
}

test(
  "clicking a net worth legend item hides its series and the URL remembers it",
  { tag: "@net-worth" },
  async ({ page }) => {
    await page.goto("/networth?legend=true");
    const legendItem = page
      .getByRole("main")
      .getByRole("button", { name: "Investments", exact: true });
    const hiddenLegend = page
      .getByRole("main")
      .locator("button.MuiChartsLegend-hidden");

    await expect(hiddenLegend).toHaveCount(0);
    await legendItem.click();
    await expect(hiddenLegend).toHaveText("Investments");
    const hiddenSeries = new URL(page.url()).searchParams.get("hiddenNetWorth");
    expect(hiddenSeries).toMatch(/^item-/);

    await page.reload();
    await expect(legendItem).toHaveClass(/MuiChartsLegend-hidden/);

    await legendItem.click();
    await expect(hiddenLegend).toHaveCount(0);
    await expect(page).not.toHaveURL(/hiddenNetWorth/);
  },
);

test("double-clicking a net worth legend item solos it and then restores all", { tag: "@net-worth" }, async ({ page }) => {
  await page.goto("/networth?legend=true");
  const legendButton = (name) =>
    page.getByRole("main").getByRole("button", { name, exact: true });
  const hiddenLegend = page
    .getByRole("main")
    .locator("button.MuiChartsLegend-hidden");

  await expect(page.getByText("$600k", { exact: true })).toBeVisible();
  await legendButton("Investments").dblclick();

  await expect(hiddenLegend).toHaveCount(9);
  await expect(page.getByText("$600k", { exact: true })).toHaveCount(0);
  await expect(legendButton("Investments")).not.toHaveClass(
    /MuiChartsLegend-hidden/,
  );
  await expect(legendButton("Chequing")).toHaveClass(/MuiChartsLegend-hidden/);
  await expect(legendButton("Net")).toHaveClass(/MuiChartsLegend-hidden/);
  const hiddenSeries = new URL(page.url()).searchParams
    .get("hiddenNetWorth")
    .split(",");
  expect(hiddenSeries).toHaveLength(9);

  await page.waitForTimeout(600);
  await legendButton("Investments").dblclick();
  await expect(hiddenLegend).toHaveCount(0);
  await expect(page.getByText("$600k", { exact: true })).toBeVisible();
  await expect(page).not.toHaveURL(/hiddenNetWorth/);
});

test("double-tapping a net worth legend item solos its series", { tag: ["@net-worth", "@account-reports"] }, async ({
  page,
  browser,
}) => {
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  try {
    const touchPage = await context.newPage();
    // A context of its own has no pinned clock, and the page asks for the
    // browser's month
    await touchPage.clock.setFixedTime(new Date(TEST_NOW));
    await touchPage.goto("/networth?legend=true");
    const legendButton = touchPage
      .getByRole("main")
      .getByRole("button", { name: "Investments", exact: true });
    const hiddenLegend = touchPage
      .getByRole("main")
      .locator("button.MuiChartsLegend-hidden");

    await legendButton.tap();
    await legendButton.tap();

    await expect(hiddenLegend).toHaveCount(9);
    await expect(legendButton).not.toHaveClass(/MuiChartsLegend-hidden/);

    await touchPage.goto("/reports/account?legend=true");
    const activityLegendButton = touchPage
      .getByRole("main")
      .getByRole("button", { name: "Chequing Expenses", exact: true });
    await activityLegendButton.tap();
    await activityLegendButton.tap();

    await expect(hiddenLegend).toHaveCount(8);
    await expect(activityLegendButton).not.toHaveClass(
      /MuiChartsLegend-hidden/,
    );
    await expect(
      touchPage
        .getByRole("main")
        .getByRole("button", { name: "Savings", exact: true }),
    ).not.toHaveClass(/MuiChartsLegend-hidden/);
  } finally {
    await context.close();
  }
});

test("dragging across the net worth chart shows the change over the span", { tag: "@net-worth" }, async ({ page }) => {
  await page.goto("/networth");
  const chart = page.locator(".MuiChartsSurface-root").first();
  await expect(chart).toBeVisible();
  const box = await chart.boundingBox();
  const y = box.y + box.height / 3;
  // From the left of the plot to the right of it: the first and last months
  await page.mouse.move(box.x + box.width * 0.2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.9, y, { steps: 5 });
  // A dashed line at each end and the signed change between them
  await expect(chart.locator("line[stroke-dasharray]")).toHaveCount(2);
  await expect(chart.getByText(/^[+-]\$[\d,]+\.\d\d$/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("net-worth-span.png") });
  await page.mouse.up();
  await expect(chart.getByText(/^[+-]\$[\d,]+\.\d\d$/)).toHaveCount(0);
});

test("a dragged span measures only the items the legend shows", { tag: "@net-worth" }, async ({ page }) => {
  await page.goto("/networth?legend=true");
  const chart = page.locator(".MuiChartsSurface-root").first();
  await expect(chart).toBeVisible();
  const change = chart.getByText(/^[+-]\$[\d,]+\.\d\d$/);
  // Drags from the first months to the last and reads the change shown
  const dragChange = async () => {
    const box = await chart.boundingBox();
    const y = box.y + box.height / 3;
    await page.mouse.move(box.x + box.width * 0.2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.9, y, { steps: 10 });
    await expect(change).toBeVisible();
    const text = await change.textContent();
    await page.mouse.up();
    await expect(change).toHaveCount(0);
    return text;
  };
  const netChange = await dragChange();
  await page
    .getByRole("main")
    .getByRole("button", { name: "Investments", exact: true })
    .dblclick();
  await expect(
    page.getByRole("main").locator("button.MuiChartsLegend-hidden"),
  ).toHaveCount(9);
  expect(await dragChange()).not.toBe(netChange);
});

test("adding a net worth entry saves it", { tag: "@net-worth" }, async ({ page }) => {
  await openNetWorth(page);
  await expect(page.getByText(/1–13 of 13$/)).toBeVisible();
  await page.getByRole("button", { name: "Add entry" }).click();

  const newRow = newEntryRow(page);
  await newRow.getByRole("textbox", { name: "Amount" }).fill("44000");
  await newRow.getByRole("combobox", { name: "Item" }).fill("Inv");
  await page.getByRole("option", { name: "Investments", exact: true }).click();
  await newRow.getByRole("gridcell").nth(3).getByRole("textbox").fill("Bonus");
  // The text editor debounces input; pause as a user would before Enter
  await page.waitForTimeout(500);
  const created = waitForApi(page, "POST", "networth");
  await page.keyboard.press("Enter");
  await created;
  await expect(page.getByText(/1–14 of 14$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022 \\$44,000\\.00 Investments Bonus")).toBeVisible();

  await page.reload();
  await expect(page.getByText(/1–14 of 14$/)).toBeVisible();
  await expect(row(page, "Tue, Dec 20, 2022 \\$44,000\\.00 Investments Bonus")).toBeVisible();
  // An entry is the item's balance, so it replaces the $43,420.80 rather than
  // adding to it: net worth rises by $579.20, from $195,016.44
  await expect(figure(page, "Net worth")).toContainText("$195,595.64");
  await expect(figure(page, "Assets")).toContainText("$522,990.64");
});

test("saving an entry that can't be saved explains why", { tag: "@net-worth" }, async ({ page }) => {
  await openNetWorth(page);
  await page.getByRole("button", { name: "Add entry" }).click();
  const newRow = newEntryRow(page);

  // Pressing Enter in the amount saves the row, as in the memo cell
  await newRow.getByRole("textbox", { name: "Amount" }).fill("abc");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Enter the amount as a number.");

  await newRow.getByRole("textbox", { name: "Amount" }).fill("250");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Choose an asset or liability for this entry.");
  // Still being edited, so the person can fix it
  await expect(newRow.getByRole("combobox", { name: "Item" })).toBeVisible();
});

test("entering 0 records a sale, and the entry can be edited and deleted", { tag: "@net-worth" }, async ({ page }) => {
  await openNetWorth(page);
  await page.getByRole("button", { name: "Add entry" }).click();
  const newRow = newEntryRow(page);
  await newRow.getByRole("textbox", { name: "Amount" }).fill("0");
  // Enter picks the highlighted item, as a click would
  await newRow.getByRole("combobox", { name: "Item" }).fill("Savings B");
  await expect(page.getByRole("option").first()).toHaveText("Savings Bonds");
  await page.keyboard.press("Enter");
  // and leaves the row open for the memo
  await expect(newRow.getByRole("combobox", { name: "Item" })).toHaveValue("Savings Bonds");
  await newRow.getByRole("gridcell").nth(3).getByRole("textbox").fill("Cashed in");
  await page.waitForTimeout(500);
  const created = waitForApi(page, "POST", "networth");
  await page.keyboard.press("Enter");
  await created;
  const sale = row(page, "Tue, Dec 20, 2022 \\$0\\.00 Savings Bonds Cashed in");
  await expect(sale).toBeVisible();

  // The latest balance is 0, so December loses the $2,500 from $195,595.64
  await expect(figure(page, "Net worth")).toContainText("$193,095.64");
  await expect(figure(page, "Assets")).toContainText("$520,490.64");

  // 0 is a value rather than a blank, so editing the entry shows it
  await sale.getByRole("gridcell", { name: "$0.00" }).dblclick();
  await expect(page.locator(".MuiDataGrid-row--editing").getByRole("textbox", { name: "Amount" })).toHaveValue("0");
  await page.keyboard.press("Escape");

  // Deleting the entry brings the $2,500 back
  const deleted = waitForApi(page, "DELETE", "networth");
  await sale.getByRole("button", { name: "Delete" }).click();
  await deleted;
  await expect(sale).toHaveCount(0);
  await expect(figure(page, "Net worth")).toContainText("$195,595.64");
});

test("an entry dated in a gap carries forward until the next entry", { tag: "@net-worth" }, async ({ page }) => {
  // Student Loan was $12,000 in March and $10,500 in August, so June still
  // shows March's amount. June's net worth is Savings Bonds $2,500 less that
  // loan: -$9,500.00
  await openNetWorth(page, "/networth?endDate=2022-06");
  await expect(page.getByRole("heading", { name: "June 2022" })).toBeVisible();
  await expect(figure(page, "Net worth")).toContainText("-$9,500.00");

  await page.getByRole("button", { name: "Add entry" }).click();
  const newRow = newEntryRow(page);
  await newRow.getByRole("spinbutton", { name: "Day" }).click();
  await page.keyboard.type("15052022");
  await newRow.getByRole("textbox", { name: "Amount" }).fill("11000");
  await newRow.getByRole("combobox", { name: "Item" }).fill("Stud");
  await page.getByRole("option", { name: "Student Loan", exact: true }).click();
  await newRow.getByRole("gridcell").nth(3).getByRole("textbox").click();
  const created = waitForApi(page, "POST", "networth");
  await page.keyboard.press("Enter");
  await created;
  // Typed without a minus sign, a liability still shows and counts as owed
  await expect(row(page, "Sun, May 15, 2022 -\\$11,000\\.00 Student Loan")).toBeVisible();
  // and is stored negative, like the seeded March and August entries
  expect(await storedAmounts(page, "Student Loan")).toEqual([-12000, -11000, -10500]);

  // The May entry repeats through June and July, then August's takes over
  await page.reload();
  await expect(figure(page, "Net worth")).toContainText("-$8,500.00");
  const report = await (await page.request.get("/api/reports/networthReport?endDate=2022-12")).json();
  const studentLoan = (month) => report.months.find(({ date }) => date === month).values["item-6"];
  expect(["2022-02", "2022-03", "2022-04", "2022-05", "2022-06", "2022-07", "2022-08"].map(studentLoan)).toEqual([
    null, -12000, -12000, -11000, -11000, -11000, -10500,
  ]);
});

test("a new liability can be created from the item list", { tag: "@net-worth" }, async ({ page }) => {
  await openNetWorth(page);
  await page.getByRole("button", { name: "Add entry" }).click();
  const newRow = newEntryRow(page);
  await newRow.getByRole("textbox", { name: "Amount" }).fill("-8000");
  await newRow.getByRole("combobox", { name: "Item" }).fill("Boat");
  await expect(page.getByRole("option")).toHaveText(['"Boat" as an asset', '"Boat" as a liability']);
  const createdItem = waitForApi(page, "POST", "networth/category");
  await page.getByRole("option", { name: '"Boat" as a liability' }).click();
  await createdItem;
  await newRow.getByRole("gridcell").nth(3).getByRole("textbox").fill("Dealer");
  await page.waitForTimeout(500);
  const created = waitForApi(page, "POST", "networth");
  await page.keyboard.press("Enter");
  await created;
  await expect(row(page, "Tue, Dec 20, 2022 -\\$8,000\\.00 Boat Dealer")).toBeVisible();

  // $8,000 more owed lowers net worth from $195,595.64; the minus sign doesn't
  // make it count twice or the other way
  await page.reload();
  await expect(figure(page, "Net worth")).toContainText("$187,595.64");
  await expect(legendItems(page).filter({ hasText: /^Boat$/ })).toBeVisible();

  // Editing shows the amount as displayed, and saving another change keeps it
  // owed
  await row(page, "Tue, Dec 20, 2022 -\\$8,000\\.00 Boat Dealer").getByRole("gridcell", { name: "Dealer" }).dblclick();
  const editing = page.locator(".MuiDataGrid-row--editing");
  await expect(editing.getByRole("textbox", { name: "Amount" })).toHaveValue("-8000");
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("Dealer finance");
  await page.waitForTimeout(500);
  const updated = waitForApi(page, "PATCH", "networth");
  await page.keyboard.press("Enter");
  await updated;
  await expect(row(page, "Tue, Dec 20, 2022 -\\$8,000\\.00 Boat Dealer finance")).toBeVisible();
  await page.reload();
  await expect(row(page, "Tue, Dec 20, 2022 -\\$8,000\\.00 Boat Dealer finance")).toBeVisible();
  await expect(figure(page, "Net worth")).toContainText("$187,595.64");
  // Typed with a minus sign, it is stored as the one negative amount, not
  // flipped to positive by either save
  expect(await storedAmounts(page, "Boat")).toEqual([-8000]);
});

test("saving a liability row without changes sends nothing, and the amount typed either way stays owed", { tag: "@net-worth" }, async ({
  page,
}) => {
  await openNetWorth(page);
  const patches = [];
  page.on("request", (request) => {
    if (request.method() === "PATCH") patches.push(request.url());
  });
  const boat = (amount) => row(page, `Tue, Dec 20, 2022 -\\$${amount}\\.00 Boat Dealer finance`);
  const editing = page.locator(".MuiDataGrid-row--editing");

  // Open the row and save it as it is
  await boat("8,000").getByRole("gridcell", { name: "Dealer finance" }).dblclick();
  await expect(editing.getByRole("textbox", { name: "Amount" })).toHaveValue("-8000");
  await page.keyboard.press("Enter");
  await expect(editing).toHaveCount(0);
  await expect(boat("8,000")).toBeVisible();
  expect(patches, "an unchanged row is not saved").toEqual([]);
  expect(await storedAmounts(page, "Boat")).toEqual([-8000]);

  // A debt is owed whichever sign is typed. Each $1,000 more owed lowers net
  // worth by that much from $187,595.64.
  let shown = "8,000";
  for (const [typed, owed, owedAmount, netWorth] of [
    ["9000", "9,000", 9000, "$186,595.64"],
    ["-9500", "9,500", 9500, "$186,095.64"],
    ["8000", "8,000", 8000, "$187,595.64"],
  ]) {
    await boat(shown).getByRole("gridcell", { name: "Dealer finance" }).dblclick();
    await editing.getByRole("textbox", { name: "Amount" }).fill(typed);
    const updated = waitForApi(page, "PATCH", "networth");
    await page.keyboard.press("Enter");
    await updated;
    shown = owed;
    await expect(boat(shown)).toBeVisible();
    await expect(figure(page, "Net worth")).toContainText(netWorth);
    expect(await storedAmounts(page, "Boat")).toEqual([-owedAmount]);
  }

  // Typing the amount it already is, but positive, changes nothing
  patches.length = 0;
  await boat("8,000").getByRole("gridcell", { name: "-$8,000.00" }).dblclick();
  await editing.getByRole("textbox", { name: "Amount" }).fill("8000");
  await page.keyboard.press("Enter");
  await expect(editing).toHaveCount(0);
  await expect(boat("8,000")).toBeVisible();
  expect(patches, "-8000 typed as 8000 is not a change").toEqual([]);
});

test("the API signs entries by their item's type, whichever sign is sent", { tag: "@net-worth" }, async ({ page }) => {
  const mortgage = (await getJson(page, "networth/category")).find((item) => item.netWorthCatName === "Mortgage");
  const home = (await getJson(page, "networth/category")).find((item) => item.netWorthCatName === "Home");
  const send = async (method, data) => {
    const response = await page.request.fetch("/api/networth", { method, data });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const amountOf = async (id) =>
    (await getJson(page, "networth")).find((entry) => entry.netWorthID === id).netWorthAmt;
  const entry = { netWorthDate: "2022-12-01" };

  // New entries: a liability owed 500 and an asset worth 700, each sent with
  // the wrong sign
  const owed = (await send("POST", { ...entry, netWorthAmt: 500, netWorthCatID: mortgage.netWorthCatID })).insertId;
  const worth = (await send("POST", { ...entry, netWorthAmt: -700, netWorthCatID: home.netWorthCatID })).insertId;
  expect(await amountOf(owed)).toBe(-500);
  expect(await amountOf(worth)).toBe(700);

  // A change to the amount alone is signed for the entry's current item
  await send("PATCH", { netWorthID: owed, netWorthAmt: "900" });
  expect(await amountOf(owed)).toBe(-900);
  await send("PATCH", { netWorthID: worth, netWorthAmt: -300 });
  expect(await amountOf(worth)).toBe(300);

  // A change to the date alone leaves the amount as it is
  await send("PATCH", { netWorthID: owed, netWorthDate: "2022-12-02" });
  expect(await amountOf(owed)).toBe(-900);

  // Moving an entry to an item of the other type re-signs its amount
  await send("PATCH", { netWorthID: worth, netWorthCatID: mortgage.netWorthCatID });
  expect(await amountOf(worth)).toBe(-300);
  await send("PATCH", { netWorthID: worth, netWorthCatID: home.netWorthCatID, netWorthAmt: -250 });
  expect(await amountOf(worth)).toBe(250);

  // Zero is never negative
  await send("PATCH", { netWorthID: owed, netWorthAmt: 0 });
  expect(Object.is(await amountOf(owed), 0)).toBe(true);

  await send("DELETE", { id: owed });
  await send("DELETE", { id: worth });
});

test("changing an item's type re-signs its entries, in every open session", { tag: "@net-worth" }, async ({ page, browser }) => {
  // Another session has the page open. It gets no event for each entry, only
  // one for the item, and reloads everything because of it.
  // (both sessions load at the same time; the observer signs in on the page it watches)
  const [{ context, observer }] = await Promise.all([
    openObserver(browser, {
      reloadAfterSignIn: false,
      path: "/networth",
      ready: (view) => expect(view.getByRole("grid")).toBeVisible(),
    }),
    openNetWorth(page),
  ]);
  const owed = "Tue, Dec 20, 2022 -\\$8,000\\.00 Boat Dealer finance";
  const worth = "Tue, Dec 20, 2022 \\$8,000\\.00 Boat Dealer finance";
  await expect(row(observer, owed)).toBeVisible();

  const setType = async (type) => {
    await toolbarButton(page, "Settings").click();
    const dialog = page.getByRole("dialog", { name: "Net worth settings" });
    const saved = waitForApi(page, "PATCH", "networth/category");
    await dialog.getByRole("group", { name: "Boat", exact: true }).getByRole("button", { name: type }).click();
    await saved;
    await dialog.getByRole("button", { name: "Close" }).click();
  };

  // As an asset, the $8,000 Boat entry is worth that rather than owed. Net
  // worth rises by $16,000, from $187,595.64, and the $8,000 moves from
  // liabilities (-$335,395.00) to assets ($522,990.64 + $8,000)
  await setType("Asset");
  expect(await storedAmounts(page, "Boat")).toEqual([8000]);
  for (const view of [page, observer]) {
    await expect(row(view, worth)).toBeVisible();
    await expect(figure(view, "Net worth")).toContainText("$203,595.64");
    await expect(figure(view, "Assets")).toContainText("$530,990.64");
    await expect(figure(view, "Liabilities")).toContainText("-$327,395.00");
  }

  // Back to a liability: owed again
  await setType("Liability");
  expect(await storedAmounts(page, "Boat")).toEqual([-8000]);
  for (const view of [page, observer]) {
    await expect(row(view, owed)).toBeVisible();
    await expect(figure(view, "Net worth")).toContainText("$187,595.64");
    await expect(figure(view, "Liabilities")).toContainText("-$335,395.00");
  }
  await context.close();
});

test.describe("Net Worth undo and redo", { tag: "@net-worth" }, () => {

  // The Boat liability entry made above: -$8,000 owed, dated Dec 20, 2022
  const boatRow = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const boatEntry = async (page) => {
    const items = await getJson(page, "networth/category");
    const { netWorthCatID } = items.find((item) => item.netWorthCatName === "Boat");
    return (await getJson(page, "networth")).find((entry) => entry.netWorthCatID === netWorthCatID);
  };
  const storedEntry = async (page, id) => (await getJson(page, "networth")).find((entry) => entry.netWorthID === id);
  const undoRedoNetWorth = async (page, how, method = "PATCH") => {
    const saved = waitForApi(page, method, "networth");
    await page.getByRole("button", { name: how }).click();
    await saved;
  };
  const startEditing = (page, id) => boatRow(page, id).getByRole("gridcell").nth(3).dblclick();
  const saveWithEnter = async (page, method = "PATCH") => {
    // The text editor debounces input; pause as a user would before Enter
    await page.waitForTimeout(500);
    const saved = waitForApi(page, method, "networth");
    await page.keyboard.press("Enter");
    await saved;
  };

  test("undo and redo cover the memo and a liability's amount, keeping it owed", async ({ page }) => {
    await openNetWorth(page);
    const boat = await boatEntry(page);
    expect(boat.netWorthAmt).toBe(-8000);
    const entry = boatRow(page, boat.netWorthID);
    const netWorth = figure(page, "Net worth");
    await expect(netWorth).toContainText("$187,595.64");

    // Typed as a positive number, the debt is stored negative: $1,000 more owed
    await startEditing(page, boat.netWorthID);
    await entry.getByRole("textbox", { name: "Amount" }).fill("9000");
    await entry.getByRole("gridcell").nth(3).getByRole("textbox").fill("Dealer refinanced");
    await saveWithEnter(page);
    await expect(entry).toContainText("-$9,000.00");
    await expect(entry).toContainText("Dealer refinanced");
    await expect(netWorth).toContainText("$186,595.64");
    expect((await storedEntry(page, boat.netWorthID)).netWorthAmt).toBe(-9000);

    // One step undoes the whole edit, and the figures follow
    await undoRedoNetWorth(page, "Undo");
    await expect(entry).toContainText("-$8,000.00");
    await expect(entry).toContainText("Dealer finance");
    await expect(netWorth).toContainText("$187,595.64");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);

    await undoRedoNetWorth(page, "Redo");
    await expect(entry).toContainText("-$9,000.00");
    await expect(netWorth).toContainText("$186,595.64");
    expect((await storedEntry(page, boat.netWorthID)).netWorthAmt).toBe(-9000);
    await page.reload();
    await expect(entry).toContainText("Dealer refinanced");

    // Leave the entry as it was found (a new history after the reload)
    await startEditing(page, boat.netWorthID);
    await entry.getByRole("textbox", { name: "Amount" }).fill("-8000");
    await entry.getByRole("gridcell").nth(3).getByRole("textbox").fill("Dealer finance");
    await saveWithEnter(page);
    await expect(entry).toContainText("Dealer finance");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);
  });

  test("undo and redo cover the date and moving an entry to an asset, which flips its sign", async ({ page }) => {
    await openNetWorth(page);
    const boat = await boatEntry(page);
    const entry = boatRow(page, boat.netWorthID);
    await expect(entry).toContainText("Tue, Dec 20, 2022");

    await startEditing(page, boat.netWorthID);
    await entry.getByRole("spinbutton", { name: "Day" }).click();
    await page.keyboard.type("19");
    await entry.getByRole("combobox", { name: "Item" }).fill("Inv");
    await page.getByRole("option", { name: "Investments", exact: true }).click();
    await entry.getByRole("gridcell").nth(3).getByRole("textbox").click();
    const saved = waitForApi(page, "PATCH", "networth");
    await page.keyboard.press("Enter");
    await saved;
    // As an asset the $8,000 is worth that, not owed
    await expect(entry).toContainText("Mon, Dec 19, 2022");
    await expect(entry).toContainText("$8,000.00Investments");
    await expect(entry).not.toContainText("-$8,000.00");
    // The page refreshes its figures after a save; undoing before that lands
    // would be undone by the stale refresh. The $8,000 is no longer owed, and as an
    // asset dated before the Dec 20 Bonus entry it is not Investments' latest balance.
    await expect(figure(page, "Net worth")).toContainText("$195,595.64");
    const moved = await storedEntry(page, boat.netWorthID);
    expect(moved.netWorthAmt).toBe(8000);
    expect(moved.netWorthDate).toBe("2022-12-19");

    // Undo puts the date, the item and the owed (negative) amount back
    await undoRedoNetWorth(page, "Undo");
    await expect(entry).toContainText("Tue, Dec 20, 2022-$8,000.00Boat");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);
    await expect(figure(page, "Net worth")).toContainText("$187,595.64");

    await undoRedoNetWorth(page, "Redo");
    await expect(entry).toContainText("Mon, Dec 19, 2022$8,000.00Investments");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(moved);

    await undoRedoNetWorth(page, "Undo");
    await expect(entry).toContainText("Tue, Dec 20, 2022-$8,000.00Boat");
    await page.reload();
    await expect(entry).toContainText("Tue, Dec 20, 2022-$8,000.00BoatDealer finance");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);
  });

  test("undoing an added entry deletes it and redoing creates it again with the same ID", async ({ page }) => {
    await openNetWorth(page);
    const before = await getJson(page, "networth");
    await page.getByRole("button", { name: "Add entry" }).click();
    const newRow = newEntryRow(page);
    await newRow.getByRole("textbox", { name: "Amount" }).fill("1234");
    await newRow.getByRole("combobox", { name: "Item" }).fill("Inv");
    await page.getByRole("option", { name: "Investments", exact: true }).click();
    await newRow.getByRole("gridcell").nth(3).getByRole("textbox").fill("Undo me");
    await saveWithEnter(page, "POST");
    const added = row(page, "Tue, Dec 20, 2022 \\$1,234\\.00 Investments Undo me");
    await expect(added).toBeVisible();
    const created = (await getJson(page, "networth")).find((entry) => entry.netWorthMemo === "Undo me");
    expect(await getJson(page, "networth")).toHaveLength(before.length + 1);
    // The page refreshes its figures after a save; wait for that before undoing
    await expect(figure(page, "Net worth")).not.toContainText("$187,595.64");
    const withEntry = await figure(page, "Net worth").textContent();

    await undoRedoNetWorth(page, "Undo", "DELETE");
    await expect(added).toHaveCount(0);
    expect(await getJson(page, "networth")).toEqual(before);
    await expect(figure(page, "Net worth")).toContainText("$187,595.64");

    await undoRedoNetWorth(page, "Redo", "POST");
    await expect(added).toBeVisible();
    expect(await storedEntry(page, created.netWorthID)).toEqual(created);
    await expect(figure(page, "Net worth")).toHaveText(withEntry);

    // Leave the data as it was
    await undoRedoNetWorth(page, "Undo", "DELETE");
    await expect(added).toHaveCount(0);
    await page.reload();
    await expect(added).toHaveCount(0);
    expect(await getJson(page, "networth")).toEqual(before);
  });

  test("a deleted entry is restored with its ID and sign, and deleted again by redo", async ({ page }) => {
    await openNetWorth(page);
    const boat = await boatEntry(page);
    const entry = boatRow(page, boat.netWorthID);
    const before = await getJson(page, "networth");

    const deleted = waitForApi(page, "DELETE", "networth");
    await entry.getByRole("button", { name: "Delete" }).click();
    await deleted;
    await expect(entry).toHaveCount(0);
    // Boat's $8,000 is no longer owed
    await expect(figure(page, "Net worth")).toContainText("$195,595.64");

    await undoRedoNetWorth(page, "Undo", "POST");
    await expect(entry).toContainText("Tue, Dec 20, 2022-$8,000.00BoatDealer finance");
    await expect(figure(page, "Net worth")).toContainText("$187,595.64");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);
    expect(await getJson(page, "networth")).toHaveLength(before.length);

    await undoRedoNetWorth(page, "Redo", "DELETE");
    await expect(entry).toHaveCount(0);
    expect(await storedEntry(page, boat.netWorthID)).toBeUndefined();

    await undoRedoNetWorth(page, "Undo", "POST");
    await page.reload();
    await expect(entry).toContainText("-$8,000.00");
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);
  });

  test("the API creates an entry under an old ID only while the ID is free", async ({ page }) => {
    const boat = await boatEntry(page);
    const response = await page.request.post("/api/networth", {
      data: { ...boat, netWorthAmt: -1 },
    });
    expect(response.status()).toBe(400);
    expect(await storedEntry(page, boat.netWorthID)).toEqual(boat);
  });
});

test("settings add, rename, hide and delete assets and liabilities", { tag: "@net-worth" }, async ({ page }) => {
  await openNetWorth(page);
  await toolbarButton(page, "Settings").click();
  const dialog = page.getByRole("dialog", { name: "Net worth settings" });
  const item = (name) => dialog.getByRole("group", { name, exact: true });

  // Boat was created as a liability; make it an asset, then back, and rename it
  await item("Boat").getByRole("button", { name: "Asset" }).click();
  await expect(item("Boat").getByRole("button", { name: "Asset" })).toHaveAttribute("aria-pressed", "true");
  const renamed = waitForApi(page, "PATCH", "networth/category");
  await item("Boat").getByRole("textbox", { name: "Name" }).fill("Boat Loan");
  await item("Boat").getByRole("textbox", { name: "Name" }).press("Enter");
  await renamed;
  await item("Boat Loan").getByRole("button", { name: "Liability" }).click();
  await expect(item("Boat Loan").getByRole("button", { name: "Liability" })).toHaveAttribute("aria-pressed", "true");

  // Add one more item from the dialog
  await dialog.getByRole("textbox", { name: "New name" }).fill("Cottage");
  const added = waitForApi(page, "POST", "networth/category");
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await added;
  await expect(item("Cottage")).toBeVisible();

  // Hidden items are left out of the item list for new entries, with
  // assets listed before liabilities
  await item("Savings Bonds").getByRole("switch", { name: "Hidden" }).click();
  await expect(item("Savings Bonds").getByRole("switch", { name: "Hidden" })).toBeChecked();
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Add entry" }).click();
  await newEntryRow(page).getByRole("combobox", { name: "Item" }).click();
  await expect(page.getByRole("option")).toHaveText([
    "Cottage",
    "Home",
    "Investments",
    "Boat Loan",
    "Mortgage",
    "Student Loan",
  ]);
  await page.keyboard.press("Escape");
  await page.reload();

  // Unhide it again and delete the items. Boat Loan has an entry, which stops
  // being listed or counted, so net worth returns to $195,595.64
  await toolbarButton(page, "Settings").click();
  await item("Savings Bonds").getByRole("switch", { name: "Hidden" }).click();
  await expect(item("Savings Bonds").getByRole("switch", { name: "Hidden" })).not.toBeChecked();
  for (const name of ["Cottage", "Boat Loan"]) {
    await dialog.getByRole("button", { name: `Delete ${name}` }).click();
    const deleted = waitForApi(page, "DELETE", "networth/category");
    await page.getByRole("dialog", { name: `Delete ${name}?` }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await expect(item(name)).toHaveCount(0);
  }
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(figure(page, "Net worth")).toContainText("$195,595.64");
  await expect(row(page, "Tue, Dec 20, 2022 -\\$8,000\\.00 Boat")).toHaveCount(0);
});

test("switching a budget account off in settings leaves it out of net worth", { tag: "@net-worth" }, async ({ page }) => {
  await openNetWorth(page);
  await expect(figure(page, "Net worth")).toContainText("$195,595.64");
  await expect(legendItems(page).filter({ hasText: /^Savings$/ })).toHaveCount(1);

  await toolbarButton(page, "Settings").click();
  const dialog = page.getByRole("dialog", { name: "Net worth settings" });
  const saved = waitForApi(page, "PATCH", "account");
  await dialog.getByRole("switch", { name: "Savings", exact: true }).click();
  await saved;
  await dialog.getByRole("button", { name: "Close" }).click();

  // Savings held $10,500.00
  await expect(figure(page, "Net worth")).toContainText("$185,095.64");
  await expect(legendItems(page).filter({ hasText: /^Savings$/ })).toHaveCount(0);
  await page.reload();
  await expect(figure(page, "Net worth")).toContainText("$185,095.64");

  // Switch it back on: the account counts again
  await toolbarButton(page, "Settings").click();
  const restored = waitForApi(page, "PATCH", "account");
  await dialog.getByRole("switch", { name: "Savings", exact: true }).click();
  await restored;
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(figure(page, "Net worth")).toContainText("$195,595.64");
  await expect(legendItems(page).filter({ hasText: /^Savings$/ })).toHaveCount(1);
});

// Undo and redo of the Net Worth settings. The dialog is modal, so the tests
// close it before using the top bar. They leave the data as they found it.
test.describe("Net Worth settings undo and redo", { tag: "@net-worth" }, () => {
  const items = async (page) => getJson(page, "networth/category");
  const itemNamed = async (page, name) => (await items(page)).find((item) => item.netWorthCatName === name);

  async function openSettings(page) {
    await openNetWorth(page);
    await toolbarButton(page, "Settings").click();
    return page.getByRole("dialog", { name: "Net worth settings" });
  }
  async function closeAndUndoRedo(page, dialog, how, method) {
    await dialog.getByRole("button", { name: "Close" }).click();
    await undoRedo(page, how, method, "networth/category");
  }
  const reopen = (page) => toolbarButton(page, "Settings").click();

  test("a renamed item is undone and redone from the top bar", async ({ page }) => {
    const dialog = await openSettings(page);
    const before = await itemNamed(page, "Home");
    const renamed = waitForApi(page, "PATCH", "networth/category");
    await dialog.getByRole("group", { name: "Home", exact: true }).getByRole("textbox", { name: "Name" }).fill("Home Sweet Home");
    await dialog.getByRole("group", { name: "Home", exact: true }).getByRole("textbox", { name: "Name" }).press("Enter");
    await renamed;

    await closeAndUndoRedo(page, dialog, "Undo", "PATCH");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit asset or liability");
    expect(await itemNamed(page, "Home")).toEqual(before);
    await reopen(page);
    await expect(dialog.getByRole("group", { name: "Home", exact: true })).toBeVisible();

    await closeAndUndoRedo(page, dialog, "Redo", "PATCH");
    await expect(page.getByRole("alert")).toHaveText("Redid: edit asset or liability");
    expect((await itemNamed(page, "Home Sweet Home")).netWorthCatID).toBe(before.netWorthCatID);

    await reopen(page);
    await closeAndUndoRedo(page, dialog, "Undo", "PATCH");
    expect(await itemNamed(page, "Home")).toEqual(before);
  });

  test("an added item is deleted by undo and created again by redo; a deleted one comes back", async ({ page }) => {
    const dialog = await openSettings(page);
    const count = (await items(page)).length;
    await dialog.getByRole("textbox", { name: "New name" }).fill("Scratch Asset");
    const added = waitForApi(page, "POST", "networth/category");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    const { insertId } = await (await added).json();

    await closeAndUndoRedo(page, dialog, "Undo", "DELETE");
    await expect(page.getByRole("alert")).toHaveText("Undid: add asset or liability");
    expect(await itemNamed(page, "Scratch Asset")).toBeUndefined();
    await reopen(page);
    await expect(dialog.getByRole("group", { name: "Scratch Asset", exact: true })).toHaveCount(0);

    await closeAndUndoRedo(page, dialog, "Redo", "POST");
    await expect(page.getByRole("alert")).toHaveText("Redid: add asset or liability");
    // It comes back under its old ID
    expect(await itemNamed(page, "Scratch Asset")).toMatchObject({ netWorthCatID: insertId, netWorthCatType: "asset", netWorthCatDeleted: 0 });

    // An item with an entry is only marked deleted; undo (a POST with its ID)
    // clears the mark
    await reopen(page);
    await dialog.getByRole("button", { name: "Delete Home" }).click();
    const deleted = waitForApi(page, "DELETE", "networth/category");
    await page.getByRole("dialog", { name: "Delete Home?" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    expect((await itemNamed(page, "Home")).netWorthCatDeleted).toBe(1);
    await closeAndUndoRedo(page, dialog, "Undo", "POST");
    await expect(page.getByRole("alert")).toHaveText("Undid: delete asset or liability");
    expect((await itemNamed(page, "Home")).netWorthCatDeleted).toBe(0);
    await reopen(page);
    await expect(dialog.getByRole("group", { name: "Home", exact: true })).toBeVisible();

    // Remove the scratch item for the tests that follow
    await dialog.getByRole("button", { name: "Delete Scratch Asset" }).click();
    const removed = waitForApi(page, "DELETE", "networth/category");
    await page.getByRole("dialog", { name: "Delete Scratch Asset?" }).getByRole("button", { name: "Delete" }).click();
    await removed;
    expect((await items(page)).length).toBe(count);
  });

  test("an account switched out of net worth is undone and redone from the top bar", async ({ page }) => {
    const dialog = await openSettings(page);
    const inNetWorth = async () => (await getJson(page, "account")).find((account) => account.accountName === "Savings").accountInNetWorth;
    expect(await inNetWorth()).toBe(1);
    const saved = waitForApi(page, "PATCH", "account");
    await dialog.getByRole("switch", { name: "Savings", exact: true }).click();
    await saved;
    expect(await inNetWorth()).toBe(0);

    await dialog.getByRole("button", { name: "Close" }).click();
    await undoRedo(page, "Undo", "PATCH", "account");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit net worth setting");
    expect(await inNetWorth()).toBe(1);
    await expect(figure(page, "Net worth")).toContainText("$195,595.64");

    await undoRedo(page, "Redo", "PATCH", "account");
    expect(await inNetWorth()).toBe(0);
    await undoRedo(page, "Undo", "PATCH", "account");
    expect(await inNetWorth()).toBe(1);
  });
});

// Settings > Net Worth is the Net Worth page's settings dialog as a section
// (one component, NetWorthItems): an item added in one shows in the other.
test.describe("Net Worth items in Settings", { tag: ["@settings", "@net-worth"] }, () => {
  test("an item added in Settings shows in the Net Worth dialog and is deleted there", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: /^Net Worth/ }).click();
    await expect(page.getByRole("heading", { name: "Net Worth", level: 2, exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/settings\/net-worth$/);
    const item = (root, name) => root.getByRole("group", { name, exact: true });
    await expect(item(page, "Home")).toBeVisible();

    await page.getByRole("textbox", { name: "New name" }).fill("Sunroom");
    const added = waitForApi(page, "POST", "networth/category");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await added;
    await expect(item(page, "Sunroom")).toBeVisible();

    await openNetWorth(page);
    await toolbarButton(page, "Settings").click();
    const dialog = page.getByRole("dialog", { name: "Net worth settings" });
    await expect(item(dialog, "Sunroom")).toBeVisible();
    await dialog.getByRole("button", { name: "Delete Sunroom" }).click();
    const deleted = waitForApi(page, "DELETE", "networth/category");
    await page.getByRole("dialog", { name: "Delete Sunroom?" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await expect(item(dialog, "Sunroom")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Close" }).click();

    await page.goto("/settings/net-worth");
    await expect(item(page, "Home")).toBeVisible();
    await expect(item(page, "Sunroom")).toHaveCount(0);
  });
});

// The portfolio's ledger and its Net Worth link, through the API: a new
// account with a CAD deposit, a USD buy and a partial sale of the seeded
// AAPL (security 2), linked to a new Net Worth item. Each test builds on the
// previous one; the last removes what they added and hides the account. The
// forced refresh replaces the seeded closes of Dec 12 to 20 with the mock's.
test.describe("portfolio ledger and Net Worth link", { tag: "@portfolio" }, () => {
  const today = TEST_NOW.slice(0, 10);
  const AAPL = 2;
  let accountID;
  let itemID;
  const activityIDs = {};

  async function call(request, method, path, data) {
    const response = await request.fetch(`/api/${path}`, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
    return response.json();
  }

  async function refused(request, method, path, data, pattern) {
    const response = await request.fetch(`/api/${path}`, { method, data });
    expect(response.status(), `${method} ${path}`).toBe(400);
    expect((await response.json()).error).toMatch(pattern);
  }

  const saveActivity = (request, method, body) => call(request, method, "portfolio/activity", { ...body, today });

  async function accountOn(request, date) {
    const snapshot = await call(request, "GET", `portfolio?date=${date}`);
    return {
      ...snapshot.accounts.find((account) => account.portfolioAccountID === accountID),
      holdings: snapshot.holdings.filter((holding) => holding.portfolioAccountID === accountID),
    };
  }

  const itemEntries = async (request) =>
    (await call(request, "GET", "networth")).filter((entry) => entry.netWorthCatID === itemID);

  const linkPath = () => `portfolio/accounts/${accountID}/net-worth`;

  test("an account is created and a CAD deposit counts at once", async ({ request }) => {
    ({ insertId: accountID } = await call(request, "POST", "portfolio/accounts", { portfolioAccountName: "Test Margin" }));
    const deposit = await saveActivity(request, "POST", {
      portfolioAccountID: accountID,
      activityDate: "2022-11-01",
      activityType: "deposit",
      activityAmount: 1000,
    });
    activityIDs.deposit = deposit.activityID;
    expect(await accountOn(request, "2022-11-01")).toMatchObject({ cash: 1000, pendingCash: 0, value: 1000 });
  });

  test("a USD buy's typed CAD debit works out its rate, and clearing the rate goes back to the day's close", async ({ request }) => {
    // Typed without a sign: a buy is a debit
    const buy = await saveActivity(request, "POST", {
      portfolioAccountID: accountID,
      activityDate: "2022-11-02",
      activityFillTime: "2022-11-02T10:15-04:00",
      activityType: "buy",
      securityID: AAPL,
      activityQuantity: 2,
      activityPrice: 150.25,
      activityNativeAmount: 300.5,
      activityAmount: 410.5,
    });
    activityIDs.buy = buy.activityID;
    // The rate is the broker's own: CAD 410.50 for the USD 300.50 fill,
    // beside the seeded USD/CAD close of Nov 2
    expect(buy).toMatchObject({
      securitySymbol: "AAPL",
      securityCurrency: "USD",
      activityAmount: -410.5,
      activityConversionRate: 1.366057,
      activityMarketRate: 1.30513,
    });

    const bought = await accountOn(request, "2022-11-02");
    expect(bought).toMatchObject({ cash: 589.5, pendingCash: 0 });
    const [holding] = bought.holdings;
    expect(holding).toMatchObject({ shares: 2, cost: 410.5, avgCost: 150.25, currency: "USD" });
    expect(bought.value).toBeCloseTo(589.5 + holding.value, 2);

    // A memo doesn't move the amount
    const memo = await saveActivity(request, "PATCH", { activityID: buy.activityID, activityMemo: "Converted" });
    expect(memo).toMatchObject({ activityAmount: -410.5, activityConversionRate: 1.366057 });
    // A partial edit: a cleared rate is the day's close again, and the
    // amount the broker's fill times it, USD 300.50 x 1.30513; the value
    // stays complete
    const cleared = await saveActivity(request, "PATCH", { activityID: buy.activityID, activityConversionRate: null });
    expect(cleared).toMatchObject({ activityAmount: -392.19, activityConversionRate: 1.30513, activityQuantity: 2, activityNativeAmount: 300.5 });
    expect((await accountOn(request, "2022-11-02")).cash).toBe(607.81);
    await saveActivity(request, "PATCH", { activityID: buy.activityID, activityAmount: -410.5 });
    expect((await accountOn(request, "2022-11-02")).value).toBe(bought.value);
  });

  test("a partial USD sale booked later is pending cash until it is booked", async ({ request }) => {
    const sale = await saveActivity(request, "POST", {
      portfolioAccountID: accountID,
      activityDate: "2022-11-03",
      activityType: "sell",
      securityID: AAPL,
      activityQuantity: 1,
      activityPrice: 160,
      activityAmount: 215,
      activityBookingDate: "2022-11-07",
    });
    activityIDs.sale = sale.activityID;

    const pending = await accountOn(request, "2022-11-04");
    expect(pending).toMatchObject({ cash: 589.5, pendingCash: 215 });
    expect(pending.holdings[0]).toMatchObject({ shares: 1, cost: 205.25, avgCost: 150.25 });
    expect(pending.value).not.toBeNull();
    expect(await accountOn(request, "2022-11-07")).toMatchObject({ cash: 804.5, pendingCash: 0 });

    // Only one share is left to sell
    await refused(
      request,
      "POST",
      "portfolio/activity",
      { ...sale, activityID: undefined, activityDate: "2022-11-04", activityQuantity: 2, activityBookingDate: null, today },
      /exceed shares/,
    );
  });

  test("a manual price survives a forced refresh", async ({ request }) => {
    await call(request, "PUT", "portfolio/price", { securityID: AAPL, priceDate: today, priceClose: 123.45 });
    expect(await call(request, "POST", "portfolio/refresh", { date: today, force: true })).toEqual({ failed: [] });

    const snapshot = await call(request, "GET", `portfolio?date=${today}`);
    const price = (portfolioAccountID, securityID) =>
      snapshot.holdings.find((row) => row.portfolioAccountID === portfolioAccountID && row.securityID === securityID).price;
    expect(price(accountID, AAPL)).toBe(123.45);
    // The seeded TFSA's XEQT.TO got the mock's close
    expect(price(1, 1)).toBe(160);
  });

  test("linking replaces the previewed entries, and a changed preview needs a new confirm", async ({ request }) => {
    ({ insertId: itemID } = await call(request, "POST", "networth/category", {
      netWorthCatName: "Test Brokerage",
      netWorthCatType: "asset",
    }));
    await call(request, "POST", "networth", { netWorthCatID: itemID, netWorthDate: "2022-11-30", netWorthAmt: 500 });
    // December isn't over, so its entry stays
    await call(request, "POST", "networth", { netWorthCatID: itemID, netWorthDate: "2022-12-10", netWorthAmt: 900 });

    const first = await call(request, "POST", `${linkPath()}/preview`, { netWorthCatID: itemID, today });
    expect(first.entries.map((entry) => entry.netWorthDate)).toEqual(["2022-11-30"]);

    await call(request, "POST", "networth", { netWorthCatID: itemID, netWorthDate: "2022-11-15", netWorthAmt: 450 });
    await refused(request, "PUT", linkPath(), { netWorthCatID: itemID, today, token: first.token }, /preview changed/);

    const second = await call(request, "POST", `${linkPath()}/preview`, { netWorthCatID: itemID, today });
    expect(second.entries.map((entry) => entry.netWorthDate)).toEqual(["2022-11-30", "2022-11-15"]);
    expect(await call(request, "PUT", linkPath(), { netWorthCatID: itemID, today, token: second.token })).toEqual({
      netWorthCatID: itemID,
    });

    const { value } = await accountOn(request, "2022-11-30");
    const entries = await itemEntries(request);
    expect(entries.map(({ netWorthDate, netWorthAmt, portfolioAccountID }) => ({ netWorthDate, netWorthAmt, portfolioAccountID }))).toEqual([
      { netWorthDate: "2022-12-10", netWorthAmt: 900, portfolioAccountID: null },
      { netWorthDate: "2022-11-30", netWorthAmt: value, portfolioAccountID: accountID },
    ]);
  });

  test("a repeated sync adds no duplicates, and an activity change syncs", async ({ request }) => {
    const before = await itemEntries(request);
    await call(request, "POST", "portfolio/net-worth/sync", { today });
    await call(request, "POST", "portfolio/net-worth/sync", { today });
    expect(await itemEntries(request)).toEqual(before);

    await saveActivity(request, "PATCH", { activityID: activityIDs.deposit, activityAmount: 1100 });
    const generated = (await itemEntries(request)).find((entry) => entry.portfolioAccountID === accountID);
    const original = before.find((entry) => entry.portfolioAccountID === accountID);
    expect(generated.netWorthAmt).toBeCloseTo(original.netWorthAmt + 100, 2);
    expect(generated.netWorthID).toBe(original.netWorthID);
  });

  test("a month that becomes incomplete keeps its generated entry", async ({ request }) => {
    // A buy of a security with no saved prices makes November's value unknown.
    // (The security stays: there is no way to delete one.)
    const before = await itemEntries(request);
    const { securityID } = await call(request, "POST", "portfolio/securities", {
      securitySymbol: "NOPRICE.TO",
      securityName: "No Price",
      securityCurrency: "CAD",
    });
    const unpriced = await saveActivity(request, "POST", {
      portfolioAccountID: accountID,
      activityDate: "2022-11-10",
      activityType: "buy",
      securityID,
      activityQuantity: 1,
      activityPrice: 10,
    });
    expect((await accountOn(request, "2022-11-30")).value).toBeNull();
    expect(await itemEntries(request)).toEqual(before);
    await call(request, "DELETE", "portfolio/activity", { activityID: unpriced.activityID, today });
    expect(await itemEntries(request)).toEqual(before);
  });

  test("generated entries and their item are locked while linked", async ({ request }) => {
    const generated = (await itemEntries(request)).find((entry) => entry.portfolioAccountID === accountID);
    await refused(request, "PATCH", "networth", { netWorthID: generated.netWorthID, netWorthMemo: "Edited" }, /read-only/);
    await refused(request, "DELETE", "networth", { id: generated.netWorthID }, /read-only/);
    await refused(request, "PATCH", "networth/category", { netWorthCatID: itemID, netWorthCatType: "liability" }, /Unlink it first/);
    await refused(request, "DELETE", "networth/category", { id: itemID }, /Unlink it first/);
    // Renaming the item is fine
    await call(request, "PATCH", "networth/category", { netWorthCatID: itemID, netWorthCatName: "Test Brokerage Account" });
  });

  test("unlinking makes the generated entries manual", async ({ request }) => {
    expect(await call(request, "DELETE", linkPath())).toEqual({ netWorthCatID: null });
    const entries = await itemEntries(request);
    expect(entries.every((entry) => entry.portfolioAccountID === null)).toBe(true);
    const formerlyGenerated = entries.find((entry) => entry.netWorthDate === "2022-11-30");
    await call(request, "PATCH", "networth", { netWorthID: formerlyGenerated.netWorthID, netWorthMemo: "Edited" });

    // Leave the data as the seed had it (the account is only marked deleted,
    // so later tests don't see it)
    for (const entry of entries) await call(request, "DELETE", "networth", { id: entry.netWorthID });
    await call(request, "DELETE", "networth/category", { id: itemID });
    await call(request, "DELETE", "portfolio/activity", { ids: Object.values(activityIDs), today });
    await call(request, "DELETE", "portfolio/accounts", { portfolioAccountID: accountID });

    // A deleted account frees its name: a new one with it starts empty
    const { insertId: newID } = await call(request, "POST", "portfolio/accounts", { portfolioAccountName: "Test Margin" });
    expect(newID).not.toBe(accountID);
    await call(request, "DELETE", "portfolio/accounts", { portfolioAccountID: newID });
    const balances = await call(request, "GET", "portfolio/balances");
    expect(balances.map((account) => account.portfolioAccountName)).toEqual(["RRSP", "TFSA"]);
  });
});

// The Portfolio's activity grid, through the page: a buy added inline and
// undone, selected rows deleted in one request, and the phone's dialog. They
// leave the data as they found it (the rows they add are deleted again).
// Saves SPLT.TO (the mock price source's one split: 2 for 1 on Dec 1),
// buys 10 of it in the TFSA on Nov 15 at $160, and refreshes the prices:
// the backfill from a week before the buy saves the split, so the
// Portfolio's note points it out. A refresh that isn't forced leaves the
// seeded securities alone. Returns the buy's ID.
async function addSplitSecurityBuy(page) {
  const today = TEST_NOW.slice(0, 10);
  const security = await page.request.post("/api/portfolio/securities", {
    data: { securitySymbol: "SPLT.TO", securityName: "Split Test Fund", securityCurrency: "CAD" },
  });
  expect(security.ok(), await security.text()).toBe(true);
  const { securityID } = await security.json();
  const bought = await page.request.post("/api/portfolio/activity", {
    data: { portfolioAccountID: 1, activityDate: "2022-11-15", activityType: "buy", securityID, activityQuantity: 10, activityPrice: 160, today },
  });
  expect(bought.ok(), await bought.text()).toBe(true);
  const refreshed = await page.request.post("/api/portfolio/refresh", { data: { date: today, force: false } });
  expect(await refreshed.json()).toEqual({ failed: [] });
  expect((await getJson(page, "portfolio")).splitHints).toEqual([
    { portfolioAccountID: 1, securityID, symbol: "SPLT.TO", splitDate: "2022-12-01", splitNew: 2, splitOld: 1 },
  ]);
  return (await bought.json()).activityID;
}

test.describe("portfolio activity grid", { tag: "@portfolio" }, () => {
  const today = TEST_NOW.slice(0, 10);
  const activities = async (page) => (await getJson(page, "portfolio")).activities;
  const dataRows = (page) => page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") });
  const openActivity = async (page) => {
    await page.goto("/portfolio");
    await page.getByRole("tab", { name: /^Activity/ }).click();
    await expect(dataRows(page).first()).toBeVisible();
  };
  const deleteByAPI = async (page, ids) => {
    const response = await page.request.delete("/api/portfolio/activity", { data: { ids, today } });
    expect(response.ok(), await response.text()).toBe(true);
  };
  // A TFSA activity of Dec 1 with `fields`; returns its ID
  const addByAPI = async (page, fields) => {
    const response = await page.request.post("/api/portfolio/activity", {
      data: { portfolioAccountID: 1, activityDate: "2022-12-01", ...fields, today },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).activityID;
  };
  // Saves one edit of a row: starts editing at `field`, fills the fields,
  // presses Enter and returns what was sent and what came back
  async function saveEdit(page, activityRow, field, values) {
    await activityRow.locator(`[data-field="${field}"]`).dblclick();
    for (const [name, value] of Object.entries(values)) await activityRow.locator(`[data-field="${name}"] input`).fill(value);
    const request = page.waitForRequest((r) => r.method() === "PATCH" && new URL(r.url()).pathname === "/api/portfolio/activity");
    const patched = page.waitForResponse((r) => r.request().method() === "PATCH" && new URL(r.url()).pathname === "/api/portfolio/activity");
    await page.keyboard.press("Enter");
    const response = await patched;
    return { sent: (await request).postDataJSON(), status: response.status(), saved: await response.json() };
  }

  test("a buy added in the grid is saved with its CAD amount, undone and redone", async ({ page }) => {
    await openActivity(page);
    const before = await activities(page);

    // The new row is on top, in edit mode, a buy dated today
    await page.getByRole("button", { name: "Add activity" }).click();
    const added = dataRows(page).first();
    await added.getByRole("combobox", { name: "Symbol" }).fill("XEQT");
    await page.getByRole("option", { name: /^XEQT\.TO/ }).click();
    await added.locator('[data-field="activityQuantity"] input').fill("10");
    await added.locator('[data-field="activityPrice"] input').fill("25");
    // The amount follows the fill before it is saved
    await expect(added.locator('[data-field="activityAmount"] input')).toHaveValue("-250");
    await added.locator('[data-field="activityMemo"] input').fill("Inline buy");
    const created = waitForApi(page, "POST", "portfolio/activity");
    await page.keyboard.press("Enter");
    const saved = await (await created).json();

    // A CAD security's CAD amount is worked out from the fill
    expect(saved).toMatchObject({
      activityType: "buy",
      activityDate: today,
      securitySymbol: "XEQT.TO",
      activityAmount: -250,
      activityMemo: "Inline buy",
    });
    // A row added in the grid keeps its temporary row ID, so find it by its memo
    const addedRow = dataRows(page).filter({ hasText: "Inline buy" });
    await expect(addedRow).toContainText("-$250.00");
    await expect(page.getByRole("tab", { name: `Activity (${before.length + 1})` })).toBeVisible();

    await undoRedo(page, "Undo", "DELETE", "portfolio/activity");
    await expect(addedRow).toHaveCount(0);
    expect(await activities(page)).toEqual(before);
    await expect(page.getByRole("tab", { name: `Activity (${before.length})` })).toBeVisible();

    // Redo brings it back with the same ID
    await undoRedo(page, "Redo", "POST", "portfolio/activity");
    await expect(addedRow).toContainText("Inline buy");
    expect((await activities(page)).map((row) => row.activityID)).toContain(saved.activityID);

    // Editing a cell sends only what changed, and the server works the
    // amount out again. (A row being edited has no text to find it by: use
    // its row ID.)
    const rowID = await addedRow.getAttribute("data-id");
    const editedRow = page.locator(`[role="row"][data-id="${rowID}"]`);
    await editedRow.locator('[data-field="activityQuantity"]').dblclick();
    await editedRow.locator('[data-field="activityQuantity"] input').fill("12");
    const request = page.waitForRequest((r) => r.method() === "PATCH" && new URL(r.url()).pathname === "/api/portfolio/activity");
    const patched = waitForApi(page, "PATCH", "portfolio/activity");
    await page.keyboard.press("Enter");
    expect((await request).postDataJSON()).toEqual({
      activityID: saved.activityID,
      activityQuantity: 12,
      today,
    });
    expect((await (await patched).json()).activityAmount).toBe(-300);
    await expect(editedRow).toContainText("-$300.00");

    await deleteByAPI(page, [saved.activityID]);
  });

  test("a USD buy typed with only its date, account, type, symbol, shares and price gets the day's rate and amount", async ({ page }) => {
    await openActivity(page);
    await page.getByRole("button", { name: "Add activity" }).click();
    const added = dataRows(page).first();
    // Its row ID stays after the save, while the row moves to its date
    const rowID = await added.getAttribute("data-id");
    // (The settlement date's cell has a Day too)
    await added.locator('[data-field="activityDate"]').getByRole("spinbutton", { name: "Day" }).click();
    await page.keyboard.type("30112022");
    await added.locator('[data-field="portfolioAccountID"] [role="combobox"]').click();
    await page.getByRole("option", { name: "TFSA", exact: true }).click();
    // A new row is a buy already
    await expect(added.locator('[data-field="activityType"]')).toContainText("Buy");
    await added.getByRole("combobox", { name: "Symbol" }).fill("AAPL");
    await page.getByRole("option", { name: /^AAPL/ }).first().click();
    await added.locator('[data-field="activityQuantity"] input').fill("3");
    await added.locator('[data-field="activityPrice"] input').fill("140");
    // The day's close isn't known in the browser yet, so the amount waits
    // for the save
    const amountInput = added.locator('[data-field="activityAmount"] input');
    await expect(amountInput).toHaveValue("");
    await expect(amountInput).toHaveAttribute("placeholder", "On save");
    const created = waitForApi(page, "POST", "portfolio/activity");
    await page.keyboard.press("Enter");
    const saved = await (await created).json();

    // The seeded close of Dec 1 is 1.338304 CAD per USD: 3 x 140 x 1.338304
    expect(saved).toMatchObject({
      portfolioAccountID: 1,
      activityDate: "2022-12-01",
      securitySymbol: "AAPL",
      activityConversionRate: 1.338304,
      activityAmount: -562.09,
      activityMarketRate: 1.338304,
    });
    const savedRow = page.locator(`[role="row"][data-id="${rowID}"]`);
    await expect(savedRow.locator('[data-field="activityConversionRate"]')).toHaveText("1.3383");
    await expect(savedRow.locator('[data-field="activityAmount"]')).toHaveText("-$562.09");

    await deleteByAPI(page, [saved.activityID]);
  });

  test("a typed amount works out the rate, and a typed rate the amount", async ({ page }) => {
    const activityID = await addByAPI(page, { activityType: "buy", securityID: 2, activityQuantity: 3, activityPrice: 140 });
    await openActivity(page);
    const activityRow = page.locator(`[role="row"][data-id="${activityID}"]`);
    const amountCell = activityRow.locator('[data-field="activityAmount"]');
    const rateCell = activityRow.locator('[data-field="activityConversionRate"]');
    // The day's close, so no difference beside it
    await expect(amountCell).toHaveText("-$562.09");
    await expect(rateCell).toHaveText("1.3383");

    // While the row is edited, the field typed last decides the other: the
    // rate follows a typed amount (600 / 420) and then the shares (600 /
    // 560), and the amount follows a typed rate (560 x 1.35). Nothing is
    // saved until Enter, so Escape leaves the row as it was.
    await amountCell.dblclick();
    await amountCell.locator("input").fill("600");
    await expect(rateCell.locator("input")).toHaveValue("1.428571");
    await activityRow.locator('[data-field="activityQuantity"] input').fill("4");
    await expect(rateCell.locator("input")).toHaveValue("1.071429");
    await rateCell.locator("input").fill("1.35");
    await expect(amountCell.locator("input")).toHaveValue("-756");
    await page.keyboard.press("Escape");
    await expect(amountCell).toHaveText("-$562.09");
    await expect(rateCell).toHaveText("1.3383");

    // The broker's debit, typed without a sign: CAD 600 for USD 420 is
    // 1.428571, 6.7% above the day's close of 1.338304
    const typed = await saveEdit(page, activityRow, "activityAmount", { activityAmount: "600" });
    expect(typed.sent).toEqual({ activityID, activityAmount: -600, today });
    expect(typed.saved).toMatchObject({ activityAmount: -600, activityConversionRate: 1.428571, activityMarketRate: 1.338304 });
    await expect(amountCell).toHaveText("-$600.00");
    await expect(rateCell).toHaveText("1.4286+6.7%");

    // More shares at that rate: 560 x 1.428571
    const moreShares = await saveEdit(page, activityRow, "activityQuantity", { activityQuantity: "4" });
    expect(moreShares.sent).toEqual({ activityID, activityQuantity: 4, today });
    expect(moreShares.saved).toMatchObject({ activityQuantity: 4, activityAmount: -800, activityConversionRate: 1.428571 });
    await expect(amountCell).toHaveText("-$800.00");

    // A typed rate works out the amount: 560 x 1.35
    const rate = await saveEdit(page, activityRow, "activityConversionRate", { activityConversionRate: "1.35" });
    expect(rate.sent).toEqual({ activityID, activityConversionRate: 1.35, today });
    expect(rate.saved).toMatchObject({ activityAmount: -756, activityConversionRate: 1.35 });
    await expect(amountCell).toHaveText("-$756.00");
    await expect(rateCell).toHaveText("1.3500+0.9%");

    await deleteByAPI(page, [activityID]);
  });

  test("a trade's time is picked in the Date cell, undone, and 12:00 AM clears it", async ({ page }) => {
    const activityID = await addByAPI(page, { activityType: "buy", securityID: 1, activityQuantity: 1, activityPrice: 25, activityMemo: "Timed buy" });
    await openActivity(page);
    const activityRow = page.locator(`[role="row"][data-id="${activityID}"]`);
    const dateCell = activityRow.locator('[data-field="activityDate"]');
    await expect(dateCell).toHaveText("Thu, Dec 01, 2022");
    const typeTime = async (hours, minutes, meridiem) => {
      await dateCell.dblclick();
      await dateCell.getByRole("spinbutton", { name: "Hours" }).click();
      await page.keyboard.type(`${hours}${minutes}${meridiem}`);
      const patched = waitForApi(page, "PATCH", "portfolio/activity");
      const request = page.waitForRequest((r) => r.method() === "PATCH" && new URL(r.url()).pathname === "/api/portfolio/activity");
      await page.keyboard.press("Enter");
      await patched;
      return (await request).postDataJSON();
    };

    // Only the time is sent, with the browser's offset (the tests run in UTC)
    expect(await typeTime("02", "15", "p")).toEqual({ activityID, activityFillTime: "2022-12-01T14:15+00:00", today });
    await expect(dateCell).toHaveText("Thu, Dec 01, 2022, 2:15 PM");
    await expect(page.getByRole("columnheader", { name: "Fill time" })).toHaveCount(0);

    await undoRedo(page, "Undo", "PATCH", "portfolio/activity");
    await expect(dateCell).toHaveText("Thu, Dec 01, 2022");
    await undoRedo(page, "Redo", "PATCH", "portfolio/activity");
    await expect(dateCell).toHaveText("Thu, Dec 01, 2022, 2:15 PM");

    // A deposit has no time: the cell follows the Type while it is edited
    await dateCell.dblclick();
    await expect(dateCell.getByRole("spinbutton", { name: "Hours" })).toBeVisible();
    await activityRow.locator('[data-field="activityType"] [role="combobox"]').click();
    await page.getByRole("option", { name: "Deposit" }).click();
    await expect(dateCell.getByRole("spinbutton", { name: "Hours" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dateCell).toHaveText("Thu, Dec 01, 2022, 2:15 PM");

    expect(await typeTime("12", "00", "a")).toEqual({ activityID, activityFillTime: null, today });
    await expect(dateCell).toHaveText("Thu, Dec 01, 2022");
    await deleteByAPI(page, [activityID]);
  });

  test("selected rows are deleted in one request and one undo brings them back", async ({ page }) => {
    const ids = [];
    for (const memo of ["Bulk A", "Bulk B"]) {
      const response = await page.request.post("/api/portfolio/activity", {
        data: { portfolioAccountID: 1, activityDate: "2022-12-19", activityType: "deposit", activityAmount: 10, activityMemo: memo, today },
      });
      ids.push((await response.json()).activityID);
    }
    await openActivity(page);
    const before = await activities(page);

    for (const id of ids)
      await page.locator(`[role="row"][data-id="${id}"]`).getByRole("checkbox", { name: "Select row" }).check();
    await page.getByRole("button", { name: "Delete selected (2)" }).click();
    await expect(page.getByRole("dialog", { name: "Delete 2 activities?" })).toBeVisible();
    const request = page.waitForRequest((r) => r.method() === "DELETE" && new URL(r.url()).pathname === "/api/portfolio/activity");
    const deleted = waitForApi(page, "DELETE", "portfolio/activity");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    expect((await request).postDataJSON()).toEqual({ ids, today });
    await deleted;
    await expect(page.getByRole("tab", { name: `Activity (${before.length - 2})` })).toBeVisible();

    await undoRedo(page, "Undo", "POST", "portfolio/activity/restore");
    await expect(page.getByRole("tab", { name: `Activity (${before.length})` })).toBeVisible();
    for (const id of ids) await expect(page.locator(`[role="row"][data-id="${id}"]`)).toHaveCount(1);
    expect((await activities(page)).map((row) => row.activityID).sort()).toEqual(before.map((row) => row.activityID).sort());

    await deleteByAPI(page, ids);
  });

  test("a closing price is set from a holding's row action", async ({ page }) => {
    await page.goto("/portfolio");
    // Only a security row has the action (XEQT.TO in both accounts and AAPL):
    // not Cash, not Total
    await expect(page.getByRole("button", { name: "Set a closing price" })).toHaveCount(3);
    await expect(page.getByRole("row", { name: /^Cash/ }).first().getByRole("button")).toHaveCount(0);

    await page.getByRole("row", { name: /AAPL/ }).getByRole("button", { name: "Set a closing price" }).click();
    const dialog = page.getByRole("dialog", { name: "Set a closing price" });
    // The row's security is chosen; the price is today's manual one, so this
    // changes nothing for the tests after it
    await expect(dialog.getByRole("combobox", { name: /Security/ })).toHaveValue(/AAPL/);
    await dialog.getByLabel(/Closing price/).fill("123.45");
    const request = page.waitForRequest((r) => r.method() === "PUT" && new URL(r.url()).pathname === "/api/portfolio/price");
    const saved = waitForApi(page, "PUT", "portfolio/price");
    await dialog.getByRole("button", { name: "Save price" }).click();
    expect((await request).postDataJSON()).toMatchObject({ priceDate: today, priceClose: 123.45 });
    await saved;
    await expect(dialog).toHaveCount(0);
  });

  test("the Symbol cell adds a security by hand when the search finds nothing", async ({ page }) => {
    await openActivity(page);
    await page.getByRole("button", { name: "Add activity" }).click();
    const added = dataRows(page).first();
    const symbol = added.getByRole("combobox", { name: "Symbol" });
    // Text with a space isn't a ticker, so nothing is searched
    await symbol.fill("my fund");
    const byHand = page.getByRole("option", { name: 'Add "my fund" by hand…' });
    await expect(byHand).toBeVisible();

    // Cancel leaves the field as it was, and the row in edit mode
    await byHand.click();
    const dialog = page.getByRole("dialog", { name: "Add a security" });
    await expect(dialog.getByLabel("Symbol")).toHaveValue("MY FUND");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(symbol).toBeVisible();

    // Saving makes the new security the cell's value
    await symbol.fill("my fund");
    await byHand.click();
    await dialog.getByLabel("Symbol").fill("HANDMADE");
    await dialog.getByLabel("Name").fill("Hand made fund");
    const created = waitForApi(page, "POST", "portfolio/securities");
    await dialog.getByRole("button", { name: "Add security" }).click();
    expect(await (await created).json()).toMatchObject({ securitySymbol: "HANDMADE", securityCurrency: "CAD" });
    await expect(dialog).toHaveCount(0);
    await expect(symbol).toHaveValue("HANDMADE");
  });

  // SPLT.TO is the mock price source's one split: 2 for 1 on Dec 1, its
  // closes 160 before it and 80 from then (Services/prices.service.js). The
  // test removes its activities again; the security and its prices stay.
  test("a split Yahoo lists is pointed out, added from the note, undone and redone", async ({ page }, testInfo) => {
    test.slow();
    const buyID = await addSplitSecurityBuy(page);
    const holding = async () =>
      (await getJson(page, "portfolio")).holdings.find((row) => row.symbol === "SPLT.TO" && row.portfolioAccountID === 1);
    // Without the split, 10 shares at the post-split price: half the value
    expect(await holding()).toMatchObject({ shares: 10, price: 80, value: 800, cost: 1600 });

    await page.goto("/portfolio");
    const note = page.getByRole("alert").filter({ hasText: "Yahoo lists a 2-for-1 split of SPLT.TO" });
    await expect(note).toHaveText(/on Dec 1, and TFSA has no Split for it\. Its value is off from that date until you add it\./);
    await page.screenshot({ path: testInfo.outputPath("split-note-desktop.png"), fullPage: true });

    // Add split opens the Activity tab with the Split filled in, in edit mode
    await note.getByRole("button", { name: "Add split" }).click();
    await expect(page).toHaveURL(/tab=activity/);
    const added = dataRows(page).first();
    await expect(added.locator('[data-field="activityType"]')).toContainText("Split");
    await expect(added.locator('[data-field="splitRatio"] input')).toHaveValue("2 for 1");
    await expect(added.getByRole("combobox", { name: "Symbol" })).toHaveValue("SPLT.TO");
    await added.locator('[data-field="activityMemo"] input').fill("From the note");
    const created = waitForApi(page, "POST", "portfolio/activity");
    await page.keyboard.press("Enter");
    const saved = await (await created).json();
    expect(saved).toMatchObject({
      portfolioAccountID: 1,
      activityDate: "2022-12-01",
      activityType: "split",
      securitySymbol: "SPLT.TO",
      activitySplitNew: 2,
      activitySplitOld: 1,
      activityAmount: null,
      activityMemo: "From the note",
    });
    const splitRow = dataRows(page).filter({ hasText: "From the note" });
    await expect(splitRow.locator('[data-field="splitRatio"]')).toHaveText("2 for 1");
    await expect(splitRow.locator('[data-field="activityAmount"]')).toHaveText("");
    await expect(note).toHaveCount(0);
    // The shares double, the cost stays and the value is whole again
    expect(await holding()).toMatchObject({ shares: 20, price: 80, value: 1600, cost: 1600, avgCost: 80 });

    await undoRedo(page, "Undo", "DELETE", "portfolio/activity");
    await expect(note).toBeVisible();
    await undoRedo(page, "Redo", "POST", "portfolio/activity");
    await expect(note).toHaveCount(0);

    // The split needs the buy: deleting both at once is fine
    await deleteByAPI(page, [saved.activityID, buyID]);
    expect((await getJson(page, "portfolio")).splitHints).toEqual([]);
  });

  test.describe("refused saves", () => {
    test.use({ allowedProblems: /HTTP 400|status of 400/ });

    test("a refused save keeps the row in edit mode and says why", async ({ page }) => {
      await openActivity(page);
      await page.getByRole("button", { name: "Add activity" }).click();
      // A buy needs a security, shares and a price
      await dataRows(page).first().locator('[data-field="activityMemo"] input').click();
      const refused = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/portfolio/activity");
      await page.keyboard.press("Enter");
      expect((await refused).status()).toBe(400);
      await expect(page.getByRole("alert")).toContainText("Choose a security");
      await expect(dataRows(page).first().getByRole("combobox", { name: "Symbol" })).toBeVisible();
    });

    test("a typed amount works out a CAD trade's fee, and one below shares x price is refused", async ({ page }) => {
      const activityID = await addByAPI(page, { activityType: "buy", securityID: 1, activityQuantity: 10, activityPrice: 25 });
      await openActivity(page);
      const activityRow = page.locator(`[role="row"][data-id="${activityID}"]`);
      await expect(activityRow.locator('[data-field="activityAmount"]')).toHaveText("-$250.00");

      // The broker's debit with its commission: 259.95 - 10 x 25
      const typed = await saveEdit(page, activityRow, "activityAmount", { activityAmount: "259.95" });
      expect(typed.sent).toEqual({ activityID, activityAmount: -259.95, today });
      expect(typed.saved).toMatchObject({ activityAmount: -259.95, activityFee: 9.95, activityConversionRate: null });
      await expect(activityRow.locator('[data-field="activityFee"]')).toHaveText("$9.95");
      await expect(activityRow.locator('[data-field="activityAmount"]')).toHaveText("-$259.95");

      // Less than 10 x 25 would be a negative fee: the price is wrong
      const refused = await saveEdit(page, activityRow, "activityAmount", { activityAmount: "25" });
      expect(refused.status).toBe(400);
      await expect(page.getByRole("alert")).toContainText("The amount is less than shares x price; check the price.");
      await expect(activityRow.locator('[data-field="activityAmount"] input')).toHaveValue("25");
      await page.keyboard.press("Escape");
      expect((await activities(page)).find((row) => row.activityID === activityID)).toMatchObject({ activityAmount: -259.95, activityFee: 9.95 });

      await deleteByAPI(page, [activityID]);
    });
  });
});

// The Type of a row of Settings > Accounts, and choosing it on a new one
const typeCell = (accountRow) => accountRow.locator('[data-field="accountType"]');
async function pickType(page, accountRow, type) {
  await typeCell(accountRow).getByRole("combobox").click();
  await page.getByRole("option", { name: type, exact: true }).click();
}

// Settings > Accounts lists investment accounts with the budget's. One is
// added with the Investment type, renamed, hidden, linked to a Net Worth item
// through the preview and the confirmation (shown locked on the Net Worth
// page), unlinked, deleted and brought back by undo, then deleted for good.
test("an investment account is added in Settings and linked to Net Worth", { tag: ["@portfolio", "@settings", "@net-worth"] }, async ({ page }) => {
  const today = TEST_NOW.slice(0, 10);
  const byId = (id) => page.locator(`[role="row"][data-id="${id}"]`);
  await page.goto("/settings/accounts");
  // Budget accounts come first, then the investment ones; the type is read-only
  // (a retrying assertion: the page may still be loading)
  await expect(page.locator('[role="row"][data-id] [data-field="accountName"]')).toHaveText([
    "Cash", "Chequing", "Old Credit Card", "Savings", "RRSP", "TFSA",
  ]);
  await expect(typeCell(byId("investment-1"))).toHaveText("Investment");
  await expect(typeCell(byId("account-1"))).toHaveText("Everyday");
  await expect(byId("account-1").getByRole("button", { name: "Net Worth link" })).toHaveCount(0);

  // Add: the type of a new row makes it an investment account (without a starting balance)
  await page.getByRole("button", { name: "Add Account" }).click();
  const added = byId("new-0");
  await expect(added.getByRole("textbox").first()).toBeFocused();
  await page.keyboard.type("UI Account");
  await page.waitForTimeout(400);
  await pickType(page, added, "Investment");
  const created = waitForApi(page, "POST", "portfolio/accounts");
  await row(page, "Chequing").getByRole("gridcell").first().click();
  const { insertId: accountID } = await (await created).json();
  const account = byId(`investment-${accountID}`);
  await expect(account).toContainText("UI Account");
  await expect(typeCell(account)).toHaveText("Investment");

  // Rename and hide it, then undo and redo
  await account.getByRole("gridcell").first().dblclick();
  await account.getByRole("textbox").first().fill("UI Account 2");
  await account.getByRole("checkbox").first().check();
  const renamed = waitForApi(page, "PATCH", "portfolio/accounts");
  await row(page, "Chequing").getByRole("gridcell").first().click();
  await renamed;
  expect(await getJson(page, "portfolio/accounts")).toContainEqual(expect.objectContaining({ portfolioAccountID: accountID, portfolioAccountName: "UI Account 2", portfolioAccountHidden: 1 }));
  await undoRedo(page, "Undo", "PATCH", "portfolio/accounts");
  expect(await getJson(page, "portfolio/accounts")).toContainEqual(expect.objectContaining({ portfolioAccountID: accountID, portfolioAccountName: "UI Account", portfolioAccountHidden: 0 }));
  await undoRedo(page, "Redo", "PATCH", "portfolio/accounts");
  await expect(account).toContainText("UI Account 2");

  // A deposit that gives November a value, and a manual entry for the link to replace
  const deposit = await page.request.post("/api/portfolio/activity", {
    data: { portfolioAccountID: accountID, activityDate: "2022-11-01", activityType: "deposit", activityAmount: 100, today },
  });
  expect(deposit.ok()).toBe(true);
  const item = await (await page.request.post("/api/networth/category", { data: { netWorthCatName: "UI Brokerage", netWorthCatType: "asset" } })).json();
  await page.request.post("/api/networth", { data: { netWorthCatID: item.insertId, netWorthDate: "2022-11-30", netWorthAmt: 500 } });
  await page.reload();

  // The first click previews what the link replaces; nothing is linked yet
  await account.getByRole("button", { name: "Net Worth link" }).click();
  const linkDialog = page.getByRole("dialog", { name: "Net Worth link: UI Account 2" });
  await linkDialog.getByRole("combobox", { name: "Net Worth item" }).selectOption({ label: "UI Brokerage" });
  await linkDialog.getByRole("button", { name: "Preview link" }).click();
  await expect(linkDialog.getByText("1 manual entry will be replaced")).toBeVisible();
  await expect(linkDialog.getByText("2022-11-30: $500.00")).toBeVisible();
  expect((await getJson(page, "portfolio/accounts")).find((one) => one.portfolioAccountID === accountID).netWorthCatID).toBeNull();

  const linked = waitForApi(page, "PUT", `portfolio/accounts/${accountID}/net-worth`);
  await linkDialog.getByRole("button", { name: "Confirm link" }).click();
  await linked;
  await expect(linkDialog).toBeHidden();
  await expect(account.locator('[data-field="netWorthName"]')).toHaveText("UI Brokerage");

  // A linked account can't be deleted until it is unlinked
  const refused = await page.request.delete("/api/portfolio/accounts", { data: { portfolioAccountID: accountID } });
  expect(refused.status()).toBe(400);
  expect((await refused.json()).error).toContain("Unlink it first");

  // The generated entry is locked on the Net Worth page
  await page.goto("/networth");
  const generated = row(page, "Wed, Nov 30, 2022 \\$100\\.00 UI Brokerage");
  await expect(generated).toBeVisible();
  await expect(generated.getByRole("img", { name: "From Portfolio" })).toBeVisible();
  await generated.getByRole("gridcell").nth(1).dblclick();
  await expect(generated.getByRole("spinbutton")).toHaveCount(0);

  // Unlinking keeps the entry as a manual one
  await page.goto("/settings/accounts");
  await account.getByRole("button", { name: "Net Worth link" }).click();
  await linkDialog.getByRole("combobox", { name: "Net Worth item" }).selectOption({ label: "No link" });
  const unlinked = waitForApi(page, "DELETE", `portfolio/accounts/${accountID}/net-worth`);
  await linkDialog.getByRole("button", { name: "Unlink" }).click();
  await unlinked;
  await expect(account.locator('[data-field="netWorthName"]')).toHaveText("");
  const entries = (await getJson(page, "networth")).filter((one) => one.netWorthCatID === item.insertId);
  expect(entries).toHaveLength(1);
  expect(entries[0].portfolioAccountID).toBeNull();

  // Delete it (its activity stays); undo brings it back, redo deletes it again
  for (const one of entries) await page.request.delete("/api/networth", { data: { id: one.netWorthID } });
  await page.request.delete("/api/networth/category", { data: { id: item.insertId } });
  await page.request.delete("/api/portfolio/activity", { data: { ids: [(await deposit.json()).activityID], today } });
  const deleted = waitForApi(page, "DELETE", "portfolio/accounts");
  await account.getByRole("button", { name: "Delete" }).click();
  await deleted;
  await expect(account).toHaveCount(0);
  expect((await getJson(page, "portfolio/accounts")).some((one) => one.portfolioAccountID === accountID)).toBe(false);
  await undoRedo(page, "Undo", "POST", "portfolio/accounts");
  await expect(account).toContainText("UI Account 2");
  expect((await getJson(page, "portfolio/accounts")).some((one) => one.portfolioAccountID === accountID)).toBe(true);
  await undoRedo(page, "Redo", "DELETE", "portfolio/accounts");
  await expect(account).toHaveCount(0);
});

// A new investment account's starting balance is an ordinary Deposit dated
// today. The test removes what it adds.
test("an investment account's starting balance becomes a deposit", { tag: ["@portfolio", "@settings"] }, async ({ page }) => {
  const today = TEST_NOW.slice(0, 10);
  const byId = (id) => page.locator(`[role="row"][data-id="${id}"]`);
  const deposits = async (accountID) =>
    (await getJson(page, "portfolio")).activities.filter((one) => one.portfolioAccountID === accountID && one.activityType === "deposit");
  await page.goto("/settings/accounts");

  // The starting balance is editable on a new row once its type is Investment,
  // and read-only (blank, with a reason) after saving
  await page.getByRole("button", { name: "Add Account" }).click();
  const added = byId("new-0");
  await expect(added.getByRole("textbox").first()).toBeFocused();
  await page.keyboard.type("UI Starting");
  await page.waitForTimeout(400);
  await pickType(page, added, "Investment");
  await added.locator('[data-field="startingBalance"]').dblclick();
  await added.locator('[data-field="startingBalance"] input').fill("250");
  const created = waitForApi(page, "POST", "portfolio/accounts");
  await row(page, "Chequing").getByRole("gridcell").first().click();
  const { insertId: accountID } = await (await created).json();
  const account = byId(`investment-${accountID}`);
  await expect(account).toContainText("UI Starting");
  await expect(account.locator('[data-field="startingBalance"]')).toHaveText("");

  // One deposit of 250 dated today, and the account's value
  expect(await deposits(accountID)).toEqual([expect.objectContaining({ activityAmount: 250, activityDate: today })]);
  const value = async () => (await getJson(page, "portfolio/balances")).find((one) => one.portfolioAccountID === accountID).value;
  expect(await value()).toBe(250);

  // The deposit shows in the Portfolio
  await page.goto(`/portfolio?account=${accountID}`);
  await page.getByRole("tab", { name: /^Activity/ }).click();
  await expect(page.getByRole("row", { name: /Deposit/ })).toContainText("$250.00");

  // Undo (delete) and redo (restore) leave exactly one deposit: the account
  // is only marked deleted, so its deposit stays and a restore adds none
  await page.goto("/settings/accounts");
  const deleted = waitForApi(page, "DELETE", "portfolio/accounts");
  await account.getByRole("button", { name: "Delete" }).click();
  await deleted;
  await undoRedo(page, "Undo", "POST", "portfolio/accounts");
  await expect(account).toContainText("UI Starting");
  expect(await deposits(accountID)).toHaveLength(1);
  await undoRedo(page, "Redo", "DELETE", "portfolio/accounts");
  await expect(account).toHaveCount(0);
  // The Portfolio leaves out a deleted account's activities
  expect(await deposits(accountID)).toHaveLength(0);

  // A restore ignores a starting balance sent with it
  const restored = await page.request.post("/api/portfolio/accounts", {
    data: { portfolioAccountID: accountID, portfolioAccountName: "UI Starting", startingBalance: 999, today },
  });
  expect(restored.ok()).toBe(true);
  expect(await deposits(accountID)).toEqual([expect.objectContaining({ activityAmount: 250 })]);

  // Clean up
  await page.request.delete("/api/portfolio/activity", { data: { ids: (await deposits(accountID)).map((one) => one.activityID), today } });
  await page.request.delete("/api/portfolio/accounts", { data: { portfolioAccountID: accountID } });
});

// The phone's list view: cards, and a full-screen dialog to add, edit and
// delete an activity. The test leaves the data as it found it.
test.describe("portfolio activity list view on a phone", { tag: "@portfolio" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  const card = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const apiActivities = async (page) => (await getJson(page, "portfolio")).activities;

  test("the dialog keeps a trade's saved time and changes it", async ({ page }) => {
    const today = TEST_NOW.slice(0, 10);
    const created = await page.request.post("/api/portfolio/activity", {
      data: { portfolioAccountID: 1, activityDate: "2022-12-01", activityType: "buy", securityID: 1, activityQuantity: 1, activityPrice: 25, activityFillTime: "2022-12-01T10:31-05:00", activityMemo: "Phone time", today },
    });
    const { activityID } = await created.json();
    const sendSave = async (dialog) => {
      const request = page.waitForRequest((r) => r.method() === "PATCH" && new URL(r.url()).pathname === "/api/portfolio/activity");
      const saved = waitForApi(page, "PATCH", "portfolio/activity");
      await dialog.getByRole("button", { name: "Save" }).tap();
      await saved;
      await expect(dialog).toBeHidden();
      return (await request).postDataJSON();
    };
    await page.goto("/portfolio");
    await page.getByRole("tab", { name: /^Activity/ }).tap();

    // Another field's edit leaves the time and its zone alone
    await card(page, activityID).tap();
    const dialog = page.getByRole("dialog", { name: "Edit activity" });
    await expect(dialog.getByRole("spinbutton", { name: "Hours" })).toHaveText("10");
    await expect(dialog.getByRole("textbox", { name: "Fill time" })).toHaveCount(0);
    await dialog.getByRole("textbox", { name: "Memo", exact: true }).fill("Phone time edited");
    expect(await sendSave(dialog)).toEqual({ activityID, activityMemo: "Phone time edited", today });

    await card(page, activityID).tap();
    await dialog.getByRole("spinbutton", { name: "Minutes" }).click();
    await page.keyboard.type("45");
    expect(await sendSave(dialog)).toEqual({ activityID, activityFillTime: "2022-12-01T10:45+00:00", today });

    const removed = await page.request.delete("/api/portfolio/activity", { data: { ids: [activityID], today } });
    expect(removed.ok()).toBe(true);
  });

  test("cards show the activity and the dialog adds, edits and deletes one with undo", async ({ page }) => {
    test.slow();
    await page.goto("/portfolio");
    // Holdings are cards too, without a total (the mock's forced refresh made
    // XEQT.TO's price 160)
    await expect(page.getByRole("row", { name: /XEQT\.TO · TFSA/ })).toContainText("150 × $160.00");
    await expect(page.getByRole("row", { name: /^Total/ })).toHaveCount(0);
    await page.getByRole("tab", { name: /^Activity/ }).tap();
    await expect(card(page, 7)).toContainText("Dividend XEQT.TO");
    await expect(page.getByRole("columnheader")).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    const before = await apiActivities(page);

    await page.getByRole("button", { name: "Add activity" }).tap();
    const dialog = page.getByRole("dialog", { name: "Add activity" });
    await dialog.getByRole("combobox", { name: "Type" }).tap();
    await page.getByRole("option", { name: "Deposit" }).tap();
    // A deposit has only the date, account, amount and memo
    await expect(dialog.getByRole("textbox", { name: "Shares" })).toHaveCount(0);
    await dialog.getByRole("textbox", { name: "Amount (CAD)" }).fill("25");
    await dialog.getByRole("textbox", { name: "Memo", exact: true }).fill("Phone deposit");
    const created = waitForApi(page, "POST", "portfolio/activity");
    await dialog.getByRole("button", { name: "Save" }).tap();
    const { activityID } = await (await created).json();
    await expect(dialog).toBeHidden();

    const added = card(page, activityID);
    await expect(added).toContainText("Deposit");
    await expect(added).toContainText("+$25.00");
    await expect(added).toContainText("Dec 20 · RRSP");

    await added.tap();
    const editDialog = page.getByRole("dialog", { name: "Edit activity" });
    await expect(editDialog.getByRole("textbox", { name: "Memo", exact: true })).toHaveValue("Phone deposit");
    await editDialog.getByRole("textbox", { name: "Memo", exact: true }).fill("Phone deposit edited");
    const saved = waitForApi(page, "PATCH", "portfolio/activity");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    expect((await apiActivities(page)).find((row) => row.activityID === activityID).activityMemo).toBe("Phone deposit edited");
    await undoRedo(page, "Undo", "PATCH", "portfolio/activity");
    expect((await apiActivities(page)).find((row) => row.activityID === activityID).activityMemo).toBe("Phone deposit");

    // Delete it from its own dialog; undo brings it back, redo removes it
    await added.tap();
    const deleted = waitForApi(page, "DELETE", "portfolio/activity");
    await editDialog.getByRole("button", { name: "Delete activity" }).tap();
    await deleted;
    await expect(added).toHaveCount(0);
    await undoRedo(page, "Undo", "POST", "portfolio/activity");
    await expect(added).toHaveCount(1);
    await undoRedo(page, "Redo", "DELETE", "portfolio/activity");
    await expect(added).toHaveCount(0);
    expect(await apiActivities(page)).toEqual(before);
  });

  test("a split note's Add split opens the dialog filled in", async ({ page }, testInfo) => {
    test.slow();
    const buyID = await addSplitSecurityBuy(page);
    await page.goto("/portfolio");
    const note = page.getByRole("alert").filter({ hasText: "Yahoo lists a 2-for-1 split of SPLT.TO" });
    await expect(note.getByRole("button", { name: "Add split" })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("split-note-cover.png"), fullPage: true });

    await note.getByRole("button", { name: "Add split" }).tap();
    const dialog = page.getByRole("dialog", { name: "Add activity" });
    await expect(dialog.getByRole("combobox", { name: "Type" })).toHaveText("Split");
    await expect(dialog.getByRole("textbox", { name: "Ratio" })).toHaveValue("2 for 1");
    // A split has no shares, amount or optional fields
    await expect(dialog.getByRole("textbox", { name: "Shares" })).toHaveCount(0);
    await expect(dialog.getByRole("textbox", { name: "Amount (CAD)" })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "More fields" })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("split-dialog-cover.png") });

    // A ratio it can't read is refused before anything is sent
    await dialog.getByRole("textbox", { name: "Ratio" }).fill("2");
    await dialog.getByRole("button", { name: "Save" }).tap();
    await expect(dialog.getByRole("alert")).toContainText("Enter the ratio, new shares for old");
    await dialog.getByRole("textbox", { name: "Ratio" }).fill("2:1");
    const created = waitForApi(page, "POST", "portfolio/activity");
    await dialog.getByRole("button", { name: "Save" }).tap();
    const saved = await (await created).json();
    expect(saved).toMatchObject({ activityType: "split", activityDate: "2022-12-01", activitySplitNew: 2, activitySplitOld: 1 });
    await expect(dialog).toBeHidden();
    await expect(note).toHaveCount(0);

    // Its card shows the ratio and no amount
    const added = card(page, saved.activityID);
    await expect(added).toContainText("Split SPLT.TO");
    await expect(added).toContainText("Dec 1 · TFSA · 2 for 1");

    const removed = await page.request.delete("/api/portfolio/activity", {
      data: { ids: [saved.activityID, buyID], today: TEST_NOW.slice(0, 10) },
    });
    expect(removed.ok()).toBe(true);
  });
});

// Settings > Accounts on a phone: cards for both kinds, and a dialog whose
// types are for a new account only. The test deletes its account
// again.
test.describe("settings accounts list view on a phone", { tag: ["@settings", "@portfolio"] }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  test("cards show both kinds and the dialog adds, edits and deletes an investment account with undo", async ({ page }) => {
    await page.goto("/settings/accounts");
    const card = (id) => page.locator(`[role="row"][data-id="${id}"]`);
    await expect(card("account-1")).toContainText("Chequing");
    await expect(card("account-1")).toContainText("Everyday");
    await expect(card("investment-1")).toContainText("TFSA");
    await expect(card("investment-1")).toContainText("Investment");
    await expect(page.getByRole("columnheader")).toHaveCount(0);

    await page.getByRole("button", { name: "Add Account" }).tap();
    const dialog = page.getByRole("dialog", { name: "Add account" });
    await dialog.getByRole("textbox", { name: "Name" }).fill("Phone Account");
    await dialog.getByRole("button", { name: /^Investment/ }).tap();
    // A new investment account's starting balance becomes a Deposit
    await expect(dialog.getByRole("textbox", { name: "Starting balance (deposited today)" })).toBeVisible();
    const created = waitForApi(page, "POST", "portfolio/accounts");
    await dialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(dialog).toBeHidden();
    const added = card(`investment-${insertId}`);
    await expect(added).toContainText("Phone Account");

    // The type can't change; the name can
    await added.tap();
    const editDialog = page.getByRole("dialog", { name: "Edit account" });
    await expect(editDialog.getByText(/Investment account\. The type can.t change/)).toBeVisible();
    // A saved one has none: its deposit is edited in the Portfolio
    await expect(editDialog.getByRole("textbox", { name: /Starting balance/ })).toHaveCount(0);
    await expect(editDialog.getByRole("button", { name: "Net Worth link" })).toBeVisible();
    await editDialog.getByRole("textbox", { name: "Name" }).fill("Phone Account 2");
    const saved = waitForApi(page, "PATCH", "portfolio/accounts");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(added).toContainText("Phone Account 2");

    // Delete it from its dialog; undo brings it back, redo deletes it again
    await added.tap();
    const deleted = waitForApi(page, "DELETE", "portfolio/accounts");
    await editDialog.getByRole("button", { name: "Delete account" }).tap();
    await deleted;
    await expect(added).toHaveCount(0);
    await undoRedo(page, "Undo", "POST", "portfolio/accounts");
    await expect(added).toContainText("Phone Account 2");
    await undoRedo(page, "Redo", "DELETE", "portfolio/accounts");
    await expect(added).toHaveCount(0);
  });
});

// Undo and redo in the Settings grids. The tests leave the data as they found
// it (an account or vendor they add is deleted again, one they delete is back).
test.describe("Settings undo and redo", { tag: "@settings" }, () => {
  const byId = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  // Settings > Accounts' rows have their own IDs (budget and investment accounts share the grid)
  const accountRow = (page, id) => byId(page, `account-${id}`);
  const clickAway = (page, name) => row(page, name).getByRole("gridcell").first().click();
  const settingsAccount = async (page, id) =>
    (await getJson(page, "account/settings")).find((account) => account.accountID === id);
  const vendorNamed = async (page, name) =>
    (await getJson(page, "vendor")).find((vendor) => vendor.vendorName === name);
  const transactionCount = async (page) => (await getJson(page, "transaction")).length;

  // The page reloads its rows after a change. Wait for that, so the next step
  // starts from the settled grid like it would for a person
  async function undoAccount(page, how, method) {
    const refreshed = waitForApi(page, "GET", "account/settings");
    await undoRedo(page, how, method, "account");
    await refreshed;
  }

  async function undoVendor(page, how, method) {
    const refreshed = waitForApi(page, "GET", "vendor");
    await undoRedo(page, how, method, "vendor");
    await refreshed;
  }

  async function openAccounts(page, count = 6) {
    await page.goto("/settings/accounts");
    await expect(page.getByText(new RegExp(`of ${count}$`))).toBeVisible();
  }

  async function openVendors(page, count = 3) {
    await page.goto("/settings/vendors");
    await expect(page.getByText(new RegExp(`of ${count}$`))).toBeVisible();
  }

  // Adds an account (new rows get the ID 0 until saved) and waits until the
  // page has reloaded, so the layout has caught up
  async function addAccount(page, name) {
    await page.getByRole("button", { name: "Add Account" }).click();
    // The name field takes the focus once the row is in edit mode
    await expect(byId(page, "new-0").getByRole("textbox").nth(0)).toBeFocused();
    await page.keyboard.type(name);
    // The grid takes the typed name after a short delay; saving sooner loses it
    await page.waitForTimeout(400);
    const created = waitForApi(page, "POST", "account");
    const refreshed = waitForApi(page, "GET", "account/settings");
    await page.keyboard.press("Enter");
    const { insertId } = await (await created).json();
    await refreshed;
    return insertId;
  }

  async function setStartingBalance(page, accountID, balance) {
    const account = accountRow(page, accountID);
    await account.getByRole("gridcell").first().dblclick();
    await account.getByRole("textbox").nth(1).fill(String(balance));
    const saved = waitForApi(page, "PATCH", "account");
    const refreshed = waitForApi(page, "GET", "account/settings");
    await clickAway(page, "Chequing");
    await saved;
    await refreshed;
  }

  async function addVendor(page, name) {
    await page.getByRole("button", { name: "Add Vendor" }).click();
    // New rows get the ID 0 until saved; the edit input has no accessible name
    await expect(byId(page, 0).getByRole("textbox")).toBeFocused();
    await page.keyboard.type(name);
    // The grid takes the typed name after a short delay; saving sooner loses it
    await page.waitForTimeout(400);
    const created = waitForApi(page, "POST", "vendor");
    await page.keyboard.press("Enter");
    return (await (await created).json()).insertId;
  }

  test("undo and redo cover an account's name, starting balance and hidden setting", async ({ page }) => {
    await openAccounts(page);
    const cash = accountRow(page, 3);
    const original = await cash.textContent();
    expect(await settingsAccount(page, 3)).toMatchObject({
      accountName: "Cash",
      accountHidden: 0,
      accountInNetWorth: 0,
      startingBalance: null,
    });

    await cash.getByRole("gridcell").first().dblclick();
    await cash.getByRole("textbox").nth(0).fill("Petty Cash");
    await cash.getByRole("textbox").nth(1).fill("100");
    // A saved account's type can't change
    await expect(typeCell(cash).getByRole("combobox")).toHaveCount(0);
    await cash.getByRole("checkbox").first().check();
    const saved = waitForApi(page, "PATCH", "account");
    const savedRefresh = waitForApi(page, "GET", "account/settings");
    await clickAway(page, "Chequing");
    await saved;
    await savedRefresh;
    await expect(cash).toContainText("Petty Cash");
    expect(await settingsAccount(page, 3)).toMatchObject({
      accountName: "Petty Cash",
      accountHidden: 1,
      startingBalance: 100,
    });
    const transactions = await transactionCount(page);

    // Undoing the first starting balance removes the start transaction again
    await undoAccount(page, "Undo", "PATCH");
    await expect(cash).toHaveText(original);
    expect(await settingsAccount(page, 3)).toMatchObject({
      accountName: "Cash",
      accountHidden: 0,
      startingBalance: null,
    });
    expect(await transactionCount(page)).toBe(transactions - 1);

    await undoAccount(page, "Redo", "PATCH");
    await expect(cash).toContainText("Petty Cash");
    expect(await settingsAccount(page, 3)).toMatchObject({
      accountName: "Petty Cash",
      accountHidden: 1,
      startingBalance: 100,
    });
    expect(await transactionCount(page)).toBe(transactions);

    await undoAccount(page, "Undo", "PATCH");
    await expect(cash).toHaveText(original);
    await page.reload();
    await expect(cash).toHaveText(original);
    expect(await settingsAccount(page, 3)).toMatchObject({
      accountName: "Cash",
      accountInNetWorth: 0,
    });
  });

  test("an added account can be undone, redone and edited, keeping its ID", async ({ page }) => {
    await openAccounts(page);
    const transactions = await transactionCount(page);
    const accountID = await addAccount(page, "Rainy Day");
    await expect(page.getByText(/of 7$/)).toBeVisible();
    expect(await settingsAccount(page, accountID)).toMatchObject({ accountName: "Rainy Day", startingBalance: null });

    // The first starting balance creates a start transaction, a change updates it
    await setStartingBalance(page, accountID, 250);
    await setStartingBalance(page, accountID, 300);
    expect(await settingsAccount(page, accountID)).toMatchObject({ startingBalance: 300 });
    expect(await transactionCount(page)).toBe(transactions + 1);
    // The grid shows it, here and when the page loads (a second tab, so this one keeps its undo history)
    await expect(accountRow(page, accountID)).toContainText("$300.00");
    const other = await page.context().newPage();
    await other.goto("/settings/accounts");
    await expect(accountRow(other, accountID)).toContainText("$300.00");
    await other.close();

    await undoAccount(page, "Undo", "PATCH");
    expect(await settingsAccount(page, accountID)).toMatchObject({ startingBalance: 250 });
    await undoAccount(page, "Redo", "PATCH");
    expect(await settingsAccount(page, accountID)).toMatchObject({ startingBalance: 300 });
    await undoAccount(page, "Undo", "PATCH");
    await undoAccount(page, "Undo", "PATCH");
    expect(await settingsAccount(page, accountID)).toMatchObject({ startingBalance: null });
    expect(await transactionCount(page)).toBe(transactions);

    // Undoing the add deletes the account
    await undoAccount(page, "Undo", "DELETE");
    await expect(page.getByText(/of 6$/)).toBeVisible();
    expect(await settingsAccount(page, accountID)).toBeUndefined();

    // Redoing it creates it again with the same ID
    await undoAccount(page, "Redo", "POST");
    await expect(page.getByText(/of 7$/)).toBeVisible();
    expect(await settingsAccount(page, accountID)).toMatchObject({ accountName: "Rainy Day" });

    await undoAccount(page, "Undo", "DELETE");
    await page.reload();
    await expect(page.getByText(/of 6$/)).toBeVisible();
    expect(await transactionCount(page)).toBe(transactions);
  });

  test("a deleted account without transactions comes back with its ID and balance", async ({ page }) => {
    await openAccounts(page);
    const transactions = await transactionCount(page);
    const accountID = await addAccount(page, "Scratch");
    await setStartingBalance(page, accountID, 75);

    // Its starting balance also leaves Available to Budget, so it asks first
    await accountRow(page, accountID).getByRole("button", { name: "Delete" }).click();
    const deleted = waitForApi(page, "DELETE", "account");
    const deletedRefresh = waitForApi(page, "GET", "account/settings");
    await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await deletedRefresh;
    await expect(page.getByText(/of 6$/)).toBeVisible();
    expect(await settingsAccount(page, accountID)).toBeUndefined();

    await undoAccount(page, "Undo", "POST");
    await expect(page.getByText(/of 7$/)).toBeVisible();
    expect(await settingsAccount(page, accountID)).toMatchObject({
      accountName: "Scratch",
      startingBalance: 75,
    });
    await undoAccount(page, "Redo", "DELETE");
    expect(await settingsAccount(page, accountID)).toBeUndefined();
    await undoAccount(page, "Undo", "POST");
    await expect(accountRow(page, accountID)).toContainText("Scratch");

    // Remove it for the tests that follow
    await accountRow(page, accountID).getByRole("button", { name: "Delete" }).click();
    const cleanedUp = waitForApi(page, "DELETE", "account");
    const cleanedUpRefresh = waitForApi(page, "GET", "account/settings");
    await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
    await cleanedUp;
    await cleanedUpRefresh;
    await page.reload();
    await expect(page.getByText(/of 6$/)).toBeVisible();
    expect(await transactionCount(page)).toBe(transactions);
  });

  test("a deleted account with transactions is brought back, transactions and all", async ({ page }) => {
    await openAccounts(page);
    const transactions = await transactionCount(page);
    const balances = await getJson(page, "account/balance");
    const cashBalance = balances.find((account) => account.accountID === 3);

    await accountRow(page, 3).getByRole("button", { name: "Delete" }).click();
    const deleted = waitForApi(page, "DELETE", "account");
    const deletedRefresh = waitForApi(page, "GET", "account/settings");
    await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await deletedRefresh;
    await expect(page.getByText(/of 5$/)).toBeVisible();
    expect(await settingsAccount(page, 3)).toBeUndefined();

    await undoAccount(page, "Undo", "POST");
    await expect(page.getByText(/of 6$/)).toBeVisible();
    await expect(accountRow(page, 3)).toContainText("Cash");
    expect(await settingsAccount(page, 3)).toMatchObject({
      accountName: "Cash",
      accountInNetWorth: 0,
    });
    expect((await getJson(page, "account/balance")).find((account) => account.accountID === 3)).toEqual(cashBalance);
    expect(await transactionCount(page)).toBe(transactions);

    await undoAccount(page, "Redo", "DELETE");
    await expect(page.getByText(/of 5$/)).toBeVisible();
    await undoAccount(page, "Undo", "POST");
    await page.reload();
    await expect(page.getByText(/of 6$/)).toBeVisible();
    expect((await getJson(page, "account/balance")).find((account) => account.accountID === 3)).toEqual(cashBalance);
    expect(await transactionCount(page)).toBe(transactions);
  });

  test.describe("when the server refuses a delete", () => {
    // The 500 this test provokes
    test.use({ allowedProblems: /HTTP 500|status of 500/ });

    test("nothing is recorded", async ({ page }) => {
      await openAccounts(page);
      await page.route("**/api/account", (route) =>
        route.request().method() === "DELETE"
          ? route.fulfill({ status: 500, json: { error: "Refused" } })
          : route.fallback(),
      );
      const refused = page.waitForResponse((response) => response.status() === 500);
      await accountRow(page, 4).getByRole("button", { name: "Delete" }).click();
      await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
      await refused;
      await expect(accountRow(page, 4)).toHaveCount(1);
      await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
    });
  });

  test("an account with one transaction that isn't its start transaction is ended, not silently kept", async ({ page }) => {
    test.slow(); // five page loads: too close to the 30s timeout when the machine is busy
    await openAccounts(page);
    const accountID = await addAccount(page, "Solo");
    const transaction = await page.request.post("/api/transaction", {
      data: {
        transactionDate: "2022-12-19",
        transactionAmt: 20,
        transactionMemo: "Only one",
        accountID,
        categoryID: 1,
      },
    });
    expect(transaction.ok()).toBe(true);
    const { insertId: transactionID } = await transaction.json();
    // Reload, so the grid knows the account's balance
    await openAccounts(page, 7);

    await accountRow(page, accountID).getByRole("button", { name: "Delete" }).click();
    const deleted = waitForApi(page, "DELETE", "account");
    const deletedRefresh = waitForApi(page, "GET", "account/settings");
    await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await deletedRefresh;
    await expect(page.getByText(/of 6$/)).toBeVisible();
    // The account isn't listed any more, but it's kept, with an end transaction
    expect(await settingsAccount(page, accountID)).toBeUndefined();
    const kept = (await getJson(page, "account")).find((account) => account.accountID === accountID);
    expect(kept.endTransactionID).toBeGreaterThan(0);
    await page.reload();
    await expect(page.getByText(/of 6$/)).toBeVisible();

    await openAccounts(page, 6);
    // Undoing isn't possible after a reload; bring the account back through the API
    const restored = await page.request.post("/api/account", { data: { accountID, accountName: "Solo" } });
    expect(restored.ok()).toBe(true);
    expect((await getJson(page, "transaction")).some((t) => t.accountID === accountID && t.transactionAmt === -20)).toBe(false);

    // Remove it for the tests that follow
    expect((await page.request.delete("/api/transaction", { data: { id: transactionID } })).ok()).toBe(true);
    expect((await page.request.delete("/api/account", { data: { id: accountID, today: TEST_NOW.slice(0, 10) } })).ok()).toBe(true);
    await openAccounts(page, 6);
  });

  test("an account whose only transactions are pending still shows its balances", async ({ page }) => {
    await openAccounts(page);
    const accountID = await addAccount(page, "Pending Only");
    const transaction = await page.request.post("/api/transaction", {
      data: {
        transactionDate: "2022-12-19",
        transactionAmt: 15,
        transactionMemo: "Not cleared yet",
        transactionPending: 1,
        accountID,
        categoryID: 1,
      },
    });
    expect(transaction.ok()).toBe(true);
    const { insertId: transactionID } = await transaction.json();

    expect(await settingsAccount(page, accountID)).toMatchObject({ balance: 0, pendingBalance: 15 });
    expect(await getJson(page, "account/balance")).toContainEqual(
      expect.objectContaining({ accountID, balance: 0, pendingBalance: 15 }),
    );
    await openAccounts(page, 7);

    // Remove it for the tests that follow
    expect((await page.request.delete("/api/transaction", { data: { id: transactionID } })).ok()).toBe(true);
    expect((await page.request.delete("/api/account", { data: { id: accountID, today: TEST_NOW.slice(0, 10) } })).ok()).toBe(true);
    await openAccounts(page, 6);
  });

  test("deleting an account sends its events to the session's other tabs, not back to its own", async ({ page }) => {
    // The page's event stream carries its tab ID; the server skips that one
    let tabId;
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname === "/api/events") tabId = url.searchParams.get("tabId");
    });
    await openAccounts(page);
    const accountID = await addAccount(page, "Echo");
    await setStartingBalance(page, accountID, 40);
    expect(tabId).toBeTruthy();

    // Two more streams for this same session (same cookies): one as the
    // page's own tab, one as another tab of the same browser
    const cookie = (await page.context().cookies()).map(({ name, value }) => `${name}=${value}`).join("; ");
    const openStream = (query) =>
      new Promise((resolve, reject) => {
        const received = [];
        const request = http.get(`http://localhost:${BACKEND_PORT}/api/events${query}`, { headers: { cookie } }, (response) => {
          response.on("data", (chunk) => received.push(chunk.toString()));
          resolve({ response, request, received });
        });
        request.on("error", reject);
      });
    const ownTab = await openStream(`?tabId=${encodeURIComponent(tabId)}`);
    const otherTab = await openStream("?tabId=another-tab");
    expect(ownTab.response.statusCode).toBe(200);
    expect(otherTab.response.statusCode).toBe(200);

    await accountRow(page, accountID).getByRole("button", { name: "Delete" }).click();
    const deleted = waitForApi(page, "DELETE", "account");
    const deletedRefresh = waitForApi(page, "GET", "account/settings");
    await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await deletedRefresh;
    await expect(page.getByText(/of 6$/)).toBeVisible();
    await expect.poll(() => otherTab.received.join("")).toContain('"type":"delete","table":"account"');
    await page.waitForTimeout(500);
    ownTab.request.destroy();
    otherTab.request.destroy();
    // Only the stream's keep-alive comments (": ping"), no events
    expect(ownTab.received.join("")).not.toContain("data:");
    await page.reload();
    await expect(page.getByText(/of 6$/)).toBeVisible();
  });

  test("a delete that matches no active account is refused", async ({ page }) => {
    await openAccounts(page);
    const before = await getJson(page, "account");
    for (const [id, status] of [
      [undefined, 400],
      ["3", 400],
      [-1, 400],
      [9999, 404],
    ]) {
      const response = await page.request.delete("/api/account", { data: { id } });
      expect(response.status(), `id ${id}`).toBe(status);
    }
    expect(await getJson(page, "account")).toEqual(before);
  });

  test("a taken account name is refused with a clear message", async ({ page }) => {
    await openAccounts(page);
    const before = await getJson(page, "account");
    const created = await page.request.post("/api/account", { data: { accountName: "Chequing" } });
    expect(created.status()).toBe(400);
    expect((await created.json()).error).toContain("already exists");
    const renamed = await page.request.patch("/api/account", { data: { accountID: 3, accountName: "Chequing" } });
    expect(renamed.status()).toBe(400);
    // A starting balance alone is a valid change that needs no account update
    const balance = await page.request.patch("/api/account", { data: { accountID: 3, startingBalance: 0 } });
    expect(balance.ok()).toBe(true);
    expect(await getJson(page, "account")).toEqual(before);
  });

  test("the API only lets an account's name, hidden, net worth and starting balance be changed", async ({ page }) => {
    await openAccounts(page);
    const cash = await settingsAccount(page, 3);
    const before = await getJson(page, "account");
    const patch = (data) => page.request.patch("/api/account", { data });

    // Invalid values are refused and change nothing
    for (const data of [
      { accountName: "No ID" },
      { accountID: "3", accountName: "Text ID" },
      { accountID: 3, accountName: "" },
      { accountID: 3, accountName: 5 },
      { accountID: 3, accountHidden: "yes" },
      { accountID: 3, accountInNetWorth: 2 },
      { accountID: 3, startingBalance: "100" },
    ])
      expect((await patch(data)).status(), JSON.stringify(data)).toBe(400);
    expect(await getJson(page, "account")).toEqual(before);

    // Fields the server manages, and unknown ones, are ignored
    const response = await patch({ accountID: 3, endTransactionID: 1, startTransactionID: 1, bogus: "x", accountHidden: true });
    expect(response.ok()).toBe(true);
    const after = (await getJson(page, "account")).find((account) => account.accountID === 3);
    expect(after).toMatchObject({ endTransactionID: null, startTransactionID: null, accountHidden: 1 });
    expect(await settingsAccount(page, 3)).toMatchObject({ accountName: "Cash", accountHidden: 1 });

    // Put it back
    expect((await patch({ accountID: 3, accountHidden: false })).ok()).toBe(true);
    await openAccounts(page);
    expect(await settingsAccount(page, 3)).toEqual(cash);
  });

  test("an account with only a starting balance asks before it is deleted; a zero balance doesn't", async ({ page }) => {
    await openAccounts(page);
    const empty = await addAccount(page, "Empty");
    await accountRow(page, empty).getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText(/of 6$/)).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Account Has Balance" })).toBeHidden();

    // A new row's temporary ID counts down from 0 for each page load
    await openAccounts(page);
    const funded = await addAccount(page, "Funded");
    await setStartingBalance(page, funded, 40);
    await accountRow(page, funded).getByRole("button", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog", { name: "Account Has Balance" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await settingsAccount(page, funded)).toBeDefined();

    // Remove it for the tests that follow
    await accountRow(page, funded).getByRole("button", { name: "Delete" }).click();
    const deleted = waitForApi(page, "DELETE", "account");
    await dialog.getByRole("button", { name: "Delete" }).click();
    await deleted;
    await page.reload();
    await expect(page.getByText(/of 6$/)).toBeVisible();
  });

  test("a failed account change changes nothing, and a new account is created whole or not at all", async ({ page }) => {
    await openAccounts(page);
    const before = await getJson(page, "account/settings");
    const transactions = await transactionCount(page);

    // Name conflict together with a starting balance change
    const patched = await page.request.patch("/api/account", {
      data: { accountID: 3, accountName: "Chequing", startingBalance: 500 },
    });
    expect(patched.status()).toBe(400);
    // Duplicate name with a starting balance on create
    const created = await page.request.post("/api/account", {
      data: { accountName: "Chequing", startingBalance: 500 },
    });
    expect(created.status()).toBe(400);
    expect(await getJson(page, "account/settings")).toEqual(before);
    expect(await transactionCount(page)).toBe(transactions);
  });

  test("POST /account only takes the whitelisted fields and refuses bad ones", async ({ page }) => {
    await openAccounts(page);
    const before = await getJson(page, "account");
    const post = (data) => page.request.post("/api/account", { data });

    for (const data of [
      {},
      { accountName: "" },
      { accountName: 5 },
      { accountName: "Bad", accountID: "7" },
      { accountName: "Bad", accountID: -1 },
      { accountName: "Bad", accountHidden: "yes" },
      { accountName: "Bad", accountInNetWorth: 2 },
      { accountName: "Bad", startingBalance: "100" },
    ])
      expect((await post(data)).status(), JSON.stringify(data)).toBe(400);
    expect(await getJson(page, "account")).toEqual(before);

    const response = await post({
      accountName: "Whitelisted",
      endTransactionID: 1,
      startTransactionID: 1,
      bogus: "x",
      accountHidden: true,
    });
    expect(response.ok()).toBe(true);
    const { insertId } = await response.json();
    const account = (await getJson(page, "account")).find((row) => row.accountID === insertId);
    expect(account).toMatchObject({
      accountName: "Whitelisted",
      endTransactionID: null,
      startTransactionID: null,
      accountHidden: 1,
    });
    expect((await page.request.delete("/api/account", { data: { id: insertId, today: TEST_NOW.slice(0, 10) } })).ok()).toBe(true);
  });

  test("a deleted account's name can be used again, and undoing the delete needs the name to be free", async ({ page }) => {
    await openAccounts(page);
    await accountRow(page, 3).getByRole("button", { name: "Delete" }).click();
    const deleted = waitForApi(page, "DELETE", "account");
    const deletedRefresh = waitForApi(page, "GET", "account/settings");
    await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await deletedRefresh;
    await expect(page.getByText(/of 5$/)).toBeVisible();
    const ended = (await getJson(page, "account")).find((account) => account.accountID === 3);
    expect(ended.accountName).toBe("Cash (deleted)");
    expect(ended.endTransactionID).not.toBeNull();

    // The name is free, so a new account can take it
    const newID = await addAccount(page, "Cash");
    // Undoing the delete would make two accounts named Cash: refused
    const refused = await page.request.post("/api/account", { data: { accountID: 3, accountName: "Cash" } });
    expect(refused.status()).toBe(400);
    expect((await refused.json()).error).toContain("already exists");
    expect((await getJson(page, "account")).find((account) => account.accountID === 3).endTransactionID).not.toBeNull();

    // Once the name is free again, the delete is undone under the old name
    expect((await page.request.delete("/api/account", { data: { id: newID, today: TEST_NOW.slice(0, 10) } })).ok()).toBe(true);
    const restored = await page.request.post("/api/account", { data: { accountID: 3, accountName: "Cash" } });
    expect(restored.ok()).toBe(true);
    expect((await getJson(page, "account")).find((account) => account.accountID === 3)).toMatchObject({
      accountName: "Cash",
      endTransactionID: null,
    });
    await openAccounts(page);
    expect(await settingsAccount(page, 3)).toMatchObject({ accountName: "Cash" });
  });

  test("a second deleted account of the same name gets a numbered suffix", async ({ page }) => {
    await openAccounts(page);
    const names = [];
    const created = [];
    for (let n = 0; n < 2; n++) {
      const { insertId } = await (await page.request.post("/api/account", { data: { accountName: "Twin" } })).json();
      const transaction = await page.request.post("/api/transaction", {
        data: { transactionDate: "2022-12-01", transactionAmt: 5, accountID: insertId, categoryID: 1, transactionMemo: "x" },
      });
      expect(transaction.ok()).toBe(true);
      created.push({ insertId, transactionID: (await transaction.json()).insertId });
      expect((await page.request.delete("/api/account", { data: { id: insertId, today: TEST_NOW.slice(0, 10) } })).ok()).toBe(true);
      names.push((await getJson(page, "account")).find((account) => account.accountID === insertId).accountName);
    }
    expect(names).toEqual(["Twin (deleted)", "Twin (deleted 2)"]);

    // Remove them for the tests that follow
    for (const { insertId, transactionID } of created) {
      const restored = await page.request.post("/api/account", { data: { accountID: insertId, accountName: `Twin ${insertId}` } });
      expect(restored.ok()).toBe(true);
      expect((await page.request.delete("/api/transaction", { data: { id: transactionID } })).ok()).toBe(true);
      expect((await page.request.delete("/api/account", { data: { id: insertId, today: TEST_NOW.slice(0, 10) } })).ok()).toBe(true);
    }
    await openAccounts(page, 6);
  });

  test("undo and redo cover renaming a vendor", async ({ page }) => {
    await openVendors(page);
    const vendor = byId(page, 3);
    await vendor.getByRole("gridcell").first().dblclick();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Northwind Fibre");
    const saved = waitForApi(page, "PATCH", "vendor");
    await clickAway(page, "FreshMart");
    await saved;
    await expect(vendor).toContainText("Northwind Fibre");

    await undoVendor(page, "Undo", "PATCH");
    await expect(vendor).toContainText("Northwind Internet");
    expect(await vendorNamed(page, "Northwind Internet")).toMatchObject({
      vendorID: 3,
    });
    await undoVendor(page, "Redo", "PATCH");
    await expect(vendor).toContainText("Northwind Fibre");
    expect(await vendorNamed(page, "Northwind Fibre")).toMatchObject({
      vendorID: 3,
    });
    await undoVendor(page, "Undo", "PATCH");
    await page.reload();
    await expect(vendor).toContainText("Northwind Internet");
    expect(await vendorNamed(page, "Northwind Fibre")).toBeUndefined();
  });

  test("an added vendor can be undone and redone with the same ID", async ({ page }) => {
    await openVendors(page);
    const vendorID = await addVendor(page, "Corner Shop");
    await expect(page.getByText(/of 4$/)).toBeVisible();

    await undoVendor(page, "Undo", "DELETE");
    await expect(page.getByText(/of 3$/)).toBeVisible();
    expect(await vendorNamed(page, "Corner Shop")).toBeUndefined();
    await undoVendor(page, "Redo", "POST");
    await expect(page.getByText(/of 4$/)).toBeVisible();
    expect(await vendorNamed(page, "Corner Shop")).toMatchObject({
      vendorID,
      vendorDeleted: 0,
    });

    // A vendor nothing uses is deleted for good; undoing that re-creates it
    const deleted = waitForApi(page, "DELETE", "vendor");
    await byId(page, vendorID).getByRole("button", { name: "Delete" }).click();
    await deleted;
    expect(await vendorNamed(page, "Corner Shop")).toBeUndefined();
    await undoVendor(page, "Undo", "POST");
    expect(await vendorNamed(page, "Corner Shop")).toMatchObject({
      vendorID,
      vendorDeleted: 0,
    });

    // Remove it for the tests that follow
    await undoVendor(page, "Redo", "DELETE");
    await page.reload();
    await expect(page.getByText(/of 3$/)).toBeVisible();
    expect(await vendorNamed(page, "Corner Shop")).toBeUndefined();
  });

  test("a deleted vendor that transactions use is restored with its ID", async ({ page }) => {
    await openVendors(page);
    const usedBefore = (await getJson(page, "transaction")).filter((transaction) => transaction.vendorID === 1).length;
    expect(usedBefore).toBeGreaterThan(0);

    const deleted = waitForApi(page, "DELETE", "vendor");
    await byId(page, 1).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await expect(page.getByText(/of 2$/)).toBeVisible();
    expect(await vendorNamed(page, "FreshMart")).toMatchObject({
      vendorID: 1,
      vendorDeleted: 1,
    });

    await undoVendor(page, "Undo", "POST");
    await expect(page.getByText(/of 3$/)).toBeVisible();
    expect(await vendorNamed(page, "FreshMart")).toMatchObject({
      vendorID: 1,
      vendorDeleted: 0,
    });
    await undoVendor(page, "Redo", "DELETE");
    expect(await vendorNamed(page, "FreshMart")).toMatchObject({
      vendorDeleted: 1,
    });
    await undoVendor(page, "Undo", "POST");
    await page.reload();
    await expect(page.getByText(/of 3$/)).toBeVisible();
    expect(await vendorNamed(page, "FreshMart")).toMatchObject({
      vendorID: 1,
      vendorDeleted: 0,
    });
    const used = (await getJson(page, "transaction")).filter((transaction) => transaction.vendorID === 1).length;
    expect(used).toBe(usedBefore);
  });

  // The other session's grid keeps its own rows: a delete event removes the
  // row, and a vendor or account that transactions use (only marked deleted,
  // so the event is an update) must go too, and come back in full on an undo
  test.describe("another session's deletes", () => {
    const openWithObserver = (page, browser, path, count) =>
      Promise.all([
        openObserver(browser, {
          reloadAfterSignIn: false,
          path,
          ready: (view) => expect(view.getByText(new RegExp(`of ${count}$`))).toBeVisible(),
        }),
        page.goto(path).then(() => expect(page.getByText(new RegExp(`of ${count}$`))).toBeVisible()),
      ]);

    test("a deleted vendor leaves the other grid, and comes back in full with an undo", async ({ page, browser }) => {
      // FreshMart is used by transactions, so it is only marked deleted
      const [{ context, observer }] = await openWithObserver(page, browser, "/settings/vendors", 3);
      await expect(byId(observer, 1)).toContainText("FreshMart");

      const deleted = waitForApi(page, "DELETE", "vendor");
      await byId(page, 1).getByRole("button", { name: "Delete" }).click();
      await deleted;
      await expect(byId(observer, 1)).toHaveCount(0);
      await expect(observer.getByText(/of 2$/)).toBeVisible();

      await undoVendor(page, "Undo", "POST");
      await expect(byId(observer, 1)).toContainText("FreshMart");
      await expect(observer.getByText(/of 3$/)).toBeVisible();

      // A vendor nothing uses is deleted for good (a delete event)
      const vendorID = await addVendor(page, "Corner Shop");
      await expect(byId(observer, vendorID)).toContainText("Corner Shop");
      const removed = waitForApi(page, "DELETE", "vendor");
      await byId(page, vendorID).getByRole("button", { name: "Delete" }).click();
      await removed;
      await expect(byId(observer, vendorID)).toHaveCount(0);
      await expect(observer.getByText(/of 3$/)).toBeVisible();
      await context.close();
    });

    test("a deleted account leaves the other grid, and comes back in full with an undo", async ({ page, browser }) => {
      const [{ context, observer }] = await openWithObserver(page, browser, "/settings/accounts", 6);
      await expect(accountRow(observer, 3)).toContainText("Cash");

      await accountRow(page, 3).getByRole("button", { name: "Delete" }).click();
      const deleted = waitForApi(page, "DELETE", "account");
      await page.getByRole("dialog", { name: "Account Has Balance" }).getByRole("button", { name: "Delete" }).click();
      await deleted;
      await expect(accountRow(observer, 3)).toHaveCount(0);
      await expect(observer.getByText(/of 5$/)).toBeVisible();

      await undoAccount(page, "Undo", "POST");
      await expect(accountRow(observer, 3)).toContainText("Cash");
      await expect(observer.getByText(/of 6$/)).toBeVisible();
      await context.close();
    });
  });

  test("the API re-creates an account or vendor under an old ID only while the ID is free", async ({ page }) => {
    await openAccounts(page);
    const cash = await settingsAccount(page, 3);
    const account = await page.request.post("/api/account", {
      data: { accountID: 3, accountName: "Not Cash", accountHidden: false },
    });
    expect(account.status()).toBe(400);
    expect(await settingsAccount(page, 3)).toEqual(cash);

    const freshMart = await vendorNamed(page, "FreshMart");
    const vendor = await page.request.post("/api/vendor", {
      data: { vendorID: freshMart.vendorID, vendorName: "Not FreshMart" },
    });
    expect(vendor.status()).toBe(400);
    expect(await vendorNamed(page, "FreshMart")).toEqual(freshMart);
  });
});

// A second session for the test user. The server doesn't echo events back to
// the session that made a change, so the observer must sign in separately.
// It signs in on `path` and waits until `ready` holds (the transactions by default)
async function openObserver(
  browser,
  { reloadAfterSignIn, path = "/transactions", ready = (view) => expect(view.getByText(/of 34$/)).toBeVisible() },
) {
  // newContext applies the project's options, saved session included, unless
  // overridden with an empty one
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const observer = await context.newPage();
  await observer.clock.setFixedTime(new Date(TEST_NOW));
  const authenticator = await addSavedPasskey(observer);
  // The sign-in screen signs in by itself with the saved passkey
  await signIn(observer, () => observer.goto(path));
  await savePasskey(authenticator);
  if (reloadAfterSignIn) await observer.reload();
  await ready(observer);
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

test("changes from another session appear without reloading", { tag: "@transactions" }, async ({ page, browser }) => {
  const [{ context, observer }] = await Promise.all([
    openObserver(browser, { reloadAfterSignIn: true }),
    openTransactions(page, 34),
  ]);

  await editMemo(page, "Sat, Oct 22, 2022", "Farmers market", "Farmers market haul");

  await expect(row(observer, "Sat, Oct 22, 2022")).toContainText("Farmers market haul");
  await context.close();
});

test("changes from another tab of the same browser appear without reloading", { tag: "@transactions" }, async ({ page, context }) => {
  // Same context, so the same session cookie: only the per-tab ID tells the
  // event stream whom to skip
  await openTransactions(page, 34);
  const otherTab = await context.newPage();
  await otherTab.clock.setFixedTime(new Date(TEST_NOW));
  await otherTab.goto("/transactions");
  await expect(otherTab.getByText(/of 34$/)).toBeVisible();

  await editMemo(page, "Sat, Oct 22, 2022", "Farmers market haul", "Farmers market");

  await expect(row(otherTab, "Sat, Oct 22, 2022")).toContainText("Farmers market");
  await expect(row(otherTab, "Sat, Oct 22, 2022")).not.toContainText("haul");
  await otherTab.close();
});

// The event stream opens once the layout loader sees a signed-in user, so
// signing in through the dialog starts live updates without a reload
test("live updates work straight after signing in", { tag: "@transactions" }, async ({ page, browser }) => {
  const [{ context, observer }] = await Promise.all([
    openObserver(browser, { reloadAfterSignIn: false }),
    openTransactions(page, 34),
  ]);

  await editMemo(page, "Fri, Nov 18, 2022", "Team lunch", "Team lunch and coffee");

  await expect(row(observer, "Fri, Nov 18, 2022")).toContainText("Team lunch and coffee");
  await context.close();
});

test("the account list's collapse button is named and hides the accounts", { tag: "@transactions" }, async ({ page }) => {
  await page.goto("/transactions");
  const collapse = page.getByRole("button", { name: "Collapse accounts" });
  await expect(collapse).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Chequing", { exact: true }).first()).toBeVisible();
  await collapse.click();
  const expand = page.getByRole("button", { name: "Expand accounts" });
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expand.click();
  await expect(page.getByRole("button", { name: "Collapse accounts" })).toBeVisible();
});

// The other session's grid keeps its own rows, so the delete event itself has
// to remove the row. Undoing brings it back (an insert event) for later tests
test("a transaction deleted in another session disappears without reloading", { tag: "@transactions" }, async ({ page, browser }) => {
  const [{ context, observer }] = await Promise.all([
    openObserver(browser, { reloadAfterSignIn: true }),
    openTransactions(page, 34),
  ]);
  await expect(shopRow(observer)).toHaveCount(1);

  await shopRow(page).getByRole("button", { name: "more" }).click();
  const deleted = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleted;

  await expect(shopRow(observer)).toHaveCount(0);
  await expect(observer.getByText(/of 33$/)).toBeVisible();

  await undoRedo(page, "Undo", "POST");
  await expect(shopRow(observer)).toHaveCount(1);
  await expect(observer.getByText(/of 34$/)).toBeVisible();
  await context.close();
});

// A selected row that another session deletes drops out of the selection
test("a selected transaction bulk-deleted in another session leaves the selection", { tag: "@transactions" }, async ({ page, browser }) => {
  const [{ context, observer }] = await Promise.all([
    openObserver(browser, { reloadAfterSignIn: true }),
    openTransactions(page, 34),
  ]);
  const errors = [];
  observer.on("pageerror", (error) => errors.push(error.message));
  const checkbox = (target, i) =>
    target.getByRole("grid").getByRole("row").filter({ has: target.getByRole("gridcell") }).nth(i)
      .getByRole("checkbox", { name: "Select row" });
  await expect(observer.getByText(/of 34$/)).toBeVisible();

  // The observer selects the first two rows, this session deletes the first
  const firstID = await page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).first().getAttribute("data-id");
  await checkbox(observer, 0).check();
  await checkbox(observer, 1).check();
  await expect(observer.getByRole("button", { name: "Delete selected (2)" })).toBeVisible();
  await checkbox(page, 0).check();
  await page.getByRole("button", { name: "Delete selected (1)" }).click();
  const deleted = waitForApi(page, "DELETE", "transaction");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await deleted;

  await expect(observer.locator(`[role="row"][data-id="${firstID}"]`)).toHaveCount(0);
  await expect(observer.getByRole("button", { name: "Delete selected (1)" })).toBeVisible();

  await undoRedo(page, "Undo", "POST");
  await expect(observer.locator(`[role="row"][data-id="${firstID}"]`)).toHaveCount(1);
  await expect(observer.getByText(/of 34$/)).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test.describe("account reports", { tag: "@account-reports" }, () => {
  const legendButton = (page, name) => page.getByRole("main").getByRole("button", { name, exact: true });
  const hiddenLegend = (page) => page.getByRole("main").locator("button.MuiChartsLegend-hidden");

  test("clicking a legend item hides only that series in its chart, and the URL remembers it", async ({ page }) => {
    await page.goto("/reports/account?legend=true");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    await expect(hiddenLegend(page)).toHaveCount(0);

    // Hide one series of the activity chart; its sibling stays
    await legendButton(page, "Chequing Expenses").click();
    await expect(hiddenLegend(page)).toHaveCount(1);
    await expect(hiddenLegend(page)).toHaveText("Chequing Expenses");
    await expect(legendButton(page, "Chequing Income")).not.toHaveClass(/MuiChartsLegend-hidden/);
    await expect(page).toHaveURL(/hiddenActivity=expenses_1/);
    await expect(page).not.toHaveURL(/hiddenBalance/);

    // The balance chart is independent
    await legendButton(page, "Savings").click();
    await expect(hiddenLegend(page)).toHaveCount(2);
    await expect(page).toHaveURL(/hiddenBalance=accountBalance_2/);

    // The state survives a reload
    await page.reload();
    await expect(hiddenLegend(page)).toHaveCount(2);
    await expect(legendButton(page, "Chequing Expenses")).toHaveClass(/MuiChartsLegend-hidden/);
    await expect(legendButton(page, "Savings")).toHaveClass(/MuiChartsLegend-hidden/);

    // Clicking again shows the series and clears the URL
    await legendButton(page, "Chequing Expenses").click();
    await legendButton(page, "Savings").click();
    await expect(hiddenLegend(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/hidden(Activity|Balance)/);

    // Net is always charted and can be hidden like any series
    await legendButton(page, "Net").click();
    await expect(page).toHaveURL(/hiddenActivity=net/);
    await expect(hiddenLegend(page)).toHaveText("Net");
  });

  test("double-clicking a legend item solos it and then restores all", async ({ page }) => {
    await page.goto("/reports/account?legend=true");

    await legendButton(page, "Chequing Expenses").dblclick();

    await expect(hiddenLegend(page)).toHaveCount(8);
    await expect(legendButton(page, "Chequing Expenses")).not.toHaveClass(/MuiChartsLegend-hidden/);
    await expect(legendButton(page, "Chequing Income")).toHaveClass(/MuiChartsLegend-hidden/);
    await expect(legendButton(page, "Net")).toHaveClass(/MuiChartsLegend-hidden/);
    await expect(legendButton(page, "Savings")).not.toHaveClass(/MuiChartsLegend-hidden/);
    const hiddenActivity = new URL(page.url()).searchParams.get("hiddenActivity");
    expect(hiddenActivity.split(",")).toHaveLength(8);

    await page.waitForTimeout(600);
    await legendButton(page, "Chequing Expenses").dblclick();
    await expect(hiddenLegend(page)).toHaveCount(0);
    await expect(page).not.toHaveURL(/hiddenActivity/);
  });

  test("select all excludes every category and deselect all clears the filter", async ({ page }) => {
    await page.goto("/reports/account");
    await expect(page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    const select = page.locator("#category-select"); // by id: with the menu open the page is aria-hidden
    // Nothing excluded: the field says so, and its label stays above the outline
    await expect(select).toHaveText("None");
    await expect(page.locator("#category-select-label")).toHaveClass(/MuiInputLabel-shrink/);
    await expect(page.locator("fieldset legend")).toHaveText("Exclude envelopes");

    await select.click();
    const options = page.getByRole("listbox").getByRole("option");
    const categoryCount = (await options.count()) - 1;
    expect(categoryCount).toBeGreaterThan(1);
    await expect(options.first()).toHaveText("Select all");
    const reloaded = page.waitForResponse((r) => r.url().includes("/api/reports/account/activity"));
    await options.first().click();
    await reloaded;

    await expect(page).toHaveURL(/filterCategories=/);
    const ids = new URL(page.url()).searchParams.get("filterCategories").split(",");
    expect(ids).toHaveLength(categoryCount);
    expect(ids.every((id) => /^\d+$/.test(id))).toBe(true);
    await expect(select).toHaveText("All excluded");
    await expect(options.first()).toHaveText("Deselect all");
    await expect(page.getByRole("listbox").getByRole("checkbox", { checked: true })).toHaveCount(categoryCount + 1);

    const cleared = page.waitForResponse((r) => r.url().includes("/api/reports/account/activity"));
    await options.first().click();
    await cleared;
    await expect(page).not.toHaveURL(/filterCategories/);
    await expect(select).toHaveText("None");
    await expect(options.first()).toHaveText("Select all");

    // A single category makes the toggle partial: "Select all" again
    await options.nth(1).click();
    await expect(options.first()).toHaveText("Select all");
    await expect(page.getByRole("listbox").getByRole("checkbox", { checked: true })).toHaveCount(1);
  });
});

// Undo and redo on Budget Config. Each test leaves the envelopes as it found them.
test.describe("Budget Config undo and redo", { tag: "@settings" }, () => {
  const byId = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const field = (page, id, name) => byId(page, id).locator(`[data-field="${name}"]`);
  const envelope = async (page, id) => (await getJson(page, "category")).find((category) => category.categoryID === id);
  const undoEnvelope = (page, how, method) => undoRedo(page, how, method, "category");

  // The row sits below its group's heading and above the next heading
  async function expectUnderGroup(page, id, groupID, nextGroupID) {
    const top = async (rowID) => (await byId(page, rowID).boundingBox()).y;
    await expect(byId(page, id)).toBeVisible();
    const y = await top(id);
    expect(y).toBeGreaterThan(await top(`group-${groupID}`));
    expect(y).toBeLessThan(await top(`group-${nextGroupID}`));
  }

  async function openBudgetConfig(page) {
    await page.goto("/settings/budget");
    await expect(row(page, "Internet")).toBeVisible();
  }

  async function saveByClickingAway(page) {
    const saved = waitForApi(page, "PATCH", "category");
    await row(page, "Rent").getByRole("gridcell").first().click();
    await saved;
  }

  // The assistant sets the pay through the API: the open page's fields follow
  test("the pay fields follow a pay change saved elsewhere", async ({ page }) => {
    await openBudgetConfig(page);
    const pay = page.getByLabel("Avg Paycheque");
    const frequency = page.getByRole("combobox", { name: "Frequency" });
    await expect(pay).toHaveValue("2100");
    await expect(frequency).toHaveText("Bi-Weekly");
    const before = await envelope(page, 1);
    const weekly = (await getJson(page, "settings/timeOptions")).find((option) => option.timeOpName === "Weekly");

    // Not this tab's request (no tab ID), so the page gets the SSE event
    const change = { categoryID: 1, categoryBudget: 950, timeOpID: weekly.timeOpID };
    expect((await page.request.patch("/api/category", { data: change })).ok()).toBe(true);
    await expect(pay).toHaveValue("950");
    await expect(frequency).toHaveText("Weekly");

    const restore = { categoryID: 1, categoryBudget: before.categoryBudget, timeOpID: before.timeOpID };
    expect((await page.request.patch("/api/category", { data: restore })).ok()).toBe(true);
    await expect(pay).toHaveValue("2100");
    await expect(frequency).toHaveText("Bi-Weekly");
    // An envelope with no group can't be made any more (api.spec.js checks
    // the refusal), so Available to Budget is always first from the API
  });

  test("the paydays and the third paycheque: saved, shown and undone", async ({ page }) => {
    const income = page.locator('[data-tour="monthly-income"]');
    const list = (name) => page.getByRole("list", { name });
    const before = await envelope(page, 1);
    await openBudgetConfig(page);
    await expect(income).toContainText("$4,550.00");
    await expect(list("Coming up")).toHaveCount(0);

    // Typed, and saved on leaving the field
    await page.getByRole("group", { name: "Next payday" }).getByRole("spinbutton").first().click();
    await page.keyboard.type("30122022");
    let saved = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await saved;
    await expect(list("Coming up").getByRole("listitem")).toHaveText([
      "Fri, Dec 30$2,100.00",
      "Fri, Jan 13, 2023$2,100.00",
      "Fri, Jan 27, 2023$2,100.00",
    ]);
    await expect(list("Months with three paycheques").getByRole("listitem")).toHaveText([
      "December 20222, 16, 30",
      "June 20232, 16, 30",
    ]);
    expect(await envelope(page, 1)).toMatchObject({ payDate: "2022-12-30", payBonus: 0 });

    // A bonus: the income is what every month brings
    const reloaded = waitForApi(page, "GET", "category");
    saved = waitForApi(page, "PATCH", "category");
    await page.getByRole("radio", { name: /^The third is a bonus/ }).check();
    await saved;
    await expect(income).toContainText("$4,200.00");
    await expect(page.getByText("Your envelopes never count on the third one.")).toBeVisible();
    // The step is recorded once the page has the saved pay
    await reloaded;
    await page.waitForTimeout(500);

    await undoEnvelope(page, "Undo", "PATCH");
    await expect(income).toContainText("$4,550.00");
    await expect(page.getByRole("radio", { name: /^Count it in my budget/ })).toBeChecked();
    await undoEnvelope(page, "Undo", "PATCH");
    await expect(list("Coming up")).toHaveCount(0);
    expect(await envelope(page, 1)).toEqual(before);

    // Picked in the calendar, it is saved at once
    await page.getByRole("button", { name: /Choose date/ }).click();
    saved = waitForApi(page, "PATCH", "category");
    await page.getByRole("gridcell", { name: "23", exact: true }).click();
    await saved;
    await expect(list("Coming up").getByRole("listitem").first()).toHaveText("Fri, Dec 23$2,100.00");
    await page.waitForTimeout(500);
    await undoEnvelope(page, "Undo", "PATCH");
    expect(await envelope(page, 1)).toEqual(before);
  });

  // Typing the pay, then opening Frequency, saves the pay (the field loses
  // the focus). The fields used to be rebuilt when that save came back, which
  // closed the list just opened.
  test("the Frequency list stays open while the pay saves", async ({ page }) => {
    await openBudgetConfig(page);
    const pay = page.getByLabel("Avg Paycheque");
    await expect(pay).toHaveValue("2100");

    // Hold the save until the list is open, as a slow network would
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route("**/api/category", async (route) => {
      if (route.request().method() === "PATCH") await held;
      await route.continue();
    });
    await pay.fill("2200");
    const saved = waitForApi(page, "PATCH", "category");
    await page.getByRole("combobox", { name: "Frequency" }).click();
    const list = page.getByRole("listbox");
    await expect(list).toBeVisible();
    const reloaded = waitForApi(page, "GET", "category");
    release();
    await saved;
    await reloaded;
    // The page renders the reloaded pay a moment after its answer
    await page.waitForTimeout(500);
    await expect(list).toBeVisible();

    await page.keyboard.press("Escape");
    await page.unroute("**/api/category");
    await pay.fill("2100");
    await saveByClickingAway(page);
    await expect(pay).toHaveValue("2100");
  });

  test("undo and redo cover every field of an edited envelope", async ({ page }) => {
    await openBudgetConfig(page);
    const before = await envelope(page, 4);
    expect(before).toMatchObject({ categoryName: "Internet", categoryBudget: 80, timeOpID: 2, catGroupID: 3, categoryHidden: 0 });

    await field(page, 4, "categoryName").dblclick();
    await field(page, 4, "categoryName").getByRole("textbox").fill("Internet Plus");
    // The budget is edited in MUI's formula editor, which opens on the focused cell
    await field(page, 4, "categoryBudgetFormula").click();
    await budgetEditor(page).press("ControlOrMeta+A");
    await page.keyboard.type("95");
    await field(page, 4, "timeOpID").getByRole("combobox").click();
    await page.getByRole("option", { name: "Yearly", exact: true }).click();
    await field(page, 4, "catGroupID").getByRole("combobox").click();
    await page.getByRole("option", { name: "Everyday", exact: true }).click();
    await field(page, 4, "categoryHidden").getByRole("checkbox").check();
    await saveByClickingAway(page);
    const edited = await envelope(page, 4);
    expect(edited).toMatchObject({ categoryName: "Internet Plus", categoryBudget: 95, timeOpID: 1, catGroupID: 4, categoryHidden: 1 });
    // The new group shows at once, not after a reload
    await expectUnderGroup(page, 4, 4, 5);

    await undoEnvelope(page, "Undo", "PATCH");
    expect(await envelope(page, 4)).toEqual(before);
    await expectUnderGroup(page, 4, 3, 4);
    await expect(field(page, 4, "categoryName")).toHaveText("Internet");
    await expect(field(page, 4, "categoryBudgetFormula")).toHaveText("$80.00");
    await expect(field(page, 4, "monthlyBudget")).toHaveText("$80.00");

    await undoEnvelope(page, "Redo", "PATCH");
    expect(await envelope(page, 4)).toEqual(edited);
    await expect(field(page, 4, "categoryName")).toHaveText("Internet Plus");

    await undoEnvelope(page, "Undo", "PATCH");
    expect(await envelope(page, 4)).toEqual(before);
  });

  test("an added envelope is deleted by undo and comes back with its ID by redo", async ({ page }) => {
    await openBudgetConfig(page);
    const envelopes = (await getJson(page, "category")).length;

    // The group's own Add button puts the row first in the group
    await byId(page, "group-4").getByRole("button", { name: "Envelope" }).click();
    await expect(byId(page, -1).getByRole("textbox").first()).toBeFocused();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Scratch Envelope");
    // The grid takes the typed name after a short delay; saving sooner loses it
    await page.waitForTimeout(400);
    const created = waitForApi(page, "POST", "category");
    await row(page, "Rent").getByRole("gridcell").first().click();
    const { insertId } = await (await created).json();
    expect(await envelope(page, insertId)).toMatchObject({ categoryName: "Scratch Envelope", catGroupID: 4 });

    await undoEnvelope(page, "Undo", "DELETE");
    expect(await envelope(page, insertId)).toBeUndefined();
    await expect(row(page, "Scratch Envelope")).toHaveCount(0);

    await undoEnvelope(page, "Redo", "POST");
    expect(await envelope(page, insertId)).toMatchObject({ categoryName: "Scratch Envelope", catGroupID: 4 });
    await expect(row(page, "Scratch Envelope")).toHaveCount(1);

    // Edited after it was added: that's a step of its own
    await field(page, -1, "categoryName").dblclick();
    await field(page, -1, "categoryName").getByRole("textbox").fill("Scratch Two");
    await saveByClickingAway(page);
    await undoEnvelope(page, "Undo", "PATCH");
    expect(await envelope(page, insertId)).toMatchObject({ categoryName: "Scratch Envelope" });

    // Remove it for the tests that follow
    await undoEnvelope(page, "Undo", "DELETE");
    expect(await envelope(page, insertId)).toBeUndefined();
    expect((await getJson(page, "category")).length).toBe(envelopes);
  });

  test("the toolbar's Add Envelope adds to the first group", async ({ page }) => {
    await openBudgetConfig(page);
    await page.getByRole("button", { name: "Add Envelope" }).click();
    await expect(byId(page, -1).getByRole("textbox").first()).toBeFocused();
    await expectUnderGroup(page, -1, 3, 4);
    // An unsaved new row goes away with Escape
    await page.keyboard.press("Escape");
    await expect(byId(page, -1)).toHaveCount(0);
  });

  test("a renamed group is undone and redone, from its row in Budget Config", async ({ page }) => {
    await openBudgetConfig(page);
    const groupName = async () => (await getJson(page, "category/group")).find((group) => group.catGroupID === 5).catGroupName;
    expect(await groupName()).toBe("Savings Goals");
    const name = field(page, "group-5", "categoryName");

    await name.dblclick();
    await name.getByRole("textbox").fill("Goals");
    await page.waitForTimeout(400);
    const saved = waitForApi(page, "PATCH", "category/group");
    await row(page, "Rent").getByRole("gridcell").first().click();
    await saved;
    expect(await groupName()).toBe("Goals");

    await undoRedo(page, "Undo", "PATCH", "category/group");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit group");
    expect(await groupName()).toBe("Savings Goals");
    await expect(name).toHaveText("Savings Goals");

    await undoRedo(page, "Redo", "PATCH", "category/group");
    expect(await groupName()).toBe("Goals");
    await undoRedo(page, "Undo", "PATCH", "category/group");
    expect(await groupName()).toBe("Savings Goals");
  });

  test("a new group is deleted from its row, undone and redone", async ({ page }) => {
    await openBudgetConfig(page);
    const groups = async () => (await getJson(page, "category/group")).map((group) => group.catGroupName);
    const before = await groups();
    expect(before).not.toContain("Scratch Group");

    // Adding a group is a step of its own: Undo deletes it, Redo adds it again
    await page.getByRole("button", { name: "Add Group" }).click();
    await page.locator(".MuiDataGrid-row--editing").getByRole("textbox").fill("Scratch Group");
    const created = waitForApi(page, "POST", "category/group");
    await row(page, "Rent").getByRole("gridcell").first().click();
    await created;
    const scratch = page.getByRole("row", { name: /^(\d+ )?Scratch Group/ });
    await expect(scratch).toBeVisible();
    expect(await groups()).toContain("Scratch Group");

    await undoRedo(page, "Undo", "DELETE", "category/group");
    await expect(page.getByRole("alert")).toHaveText("Undid: add group");
    expect(await groups()).toEqual(before);
    await expect(scratch).toHaveCount(0);

    await undoRedo(page, "Redo", "POST", "category/group");
    expect(await groups()).toContain("Scratch Group");
    await expect(scratch).toBeVisible();

    // The Delete action on the empty group's row; a group with envelopes has none
    await expect(page.getByRole("row", { name: /^(\d+ )?Housing/ }).getByRole("button", { name: "Delete group" })).toHaveCount(0);
    const deleted = waitForApi(page, "DELETE", "category/group");
    await scratch.getByRole("button", { name: "Delete group" }).click();
    await deleted;
    expect(await groups()).toEqual(before);
    await expect(scratch).toHaveCount(0);

    await undoRedo(page, "Undo", "POST", "category/group");
    await expect(page.getByRole("alert")).toHaveText("Undid: delete group");
    expect(await groups()).toContain("Scratch Group");
    await expect(scratch).toBeVisible();

    await undoRedo(page, "Redo", "DELETE", "category/group");
    expect(await groups()).toEqual(before);
    await expect(scratch).toHaveCount(0);
  });

  // An envelope with no balance. With `used`, transfers in and out reference it
  // (so deleting it only marks it deleted) and are removed again afterwards.
  for (const used of [false, true]) {
    test(`a deleted envelope ${used ? "that transfers use " : ""}comes back with its ID and values`, async ({ page }) => {
      const created = await page.request.post("/api/category", {
        data: { categoryName: "Scratch Gone", catGroupID: 4, categoryBudget: 12.5, categoryHidden: true },
      });
      expect(created.ok()).toBe(true);
      const { insertId: id } = await created.json();
      const transferIDs = [];
      if (used)
        for (const [from, to] of [[1, id], [id, 1]]) {
          const transfer = await page.request.post("/api/envelope-transfer", {
            data: { catTranDate: "2022-12-20", catTranAmt: 10, fromCategoryID: from, toCategoryID: to },
          });
          expect(transfer.ok()).toBe(true);
          transferIDs.push((await transfer.json()).insertId);
        }
      await openBudgetConfig(page);
      const before = await envelope(page, id);
      expect(before).toMatchObject({ categoryName: "Scratch Gone", categoryHidden: 1, categoryBudget: 12.5 });

      const deleted = waitForApi(page, "DELETE", "category");
      await byId(page, id).getByRole("button", { name: "Delete" }).click();
      await deleted;
      await expect(byId(page, id)).toHaveCount(0);

      await undoEnvelope(page, "Undo", "POST");
      await expect(byId(page, id)).toContainText("Scratch Gone");
      expect(await envelope(page, id)).toEqual(before);

      await undoEnvelope(page, "Redo", "DELETE");
      await expect(byId(page, id)).toHaveCount(0);
      expect(await envelope(page, id)).toEqual(used ? { ...before, categoryDeleted: 1 } : undefined);
      await undoEnvelope(page, "Undo", "POST");
      await expect(byId(page, id)).toContainText("Scratch Gone");
      expect(await envelope(page, id)).toEqual(before);

      // Remove it for the tests that follow
      for (const catTranID of transferIDs)
        expect((await page.request.delete("/api/envelope-transfer", { data: { id: catTranID } })).ok()).toBe(true);
      expect((await page.request.delete("/api/category", { data: { id } })).ok()).toBe(true);
    });
  }

  test.describe("an envelope with a balance", () => {
    // The delete that asks first fails with this 400 before it is confirmed
    test.use({ allowedProblems: /HTTP 400|status of 400/ });

    test("is deleted with its balance moved, and undo and redo move it back and forth", async ({ page }) => {
      const created = await page.request.post("/api/category", {
        data: { categoryName: "Scratch Balance", catGroupID: 4, categoryBudget: 0 },
      });
      expect(created.ok()).toBe(true);
      const { insertId } = await created.json();
      const available = async () =>
        (await getJson(page, "category/balance")).find((category) => category.categoryID === 1).Balance;
      const before = await available();
      const transfer = await page.request.post("/api/envelope-transfer", {
        data: { catTranDate: "2022-12-20", catTranAmt: 25, fromCategoryID: 1, toCategoryID: insertId },
      });
      expect(transfer.ok()).toBe(true);

      await openBudgetConfig(page);
      await byId(page, insertId).getByRole("button", { name: "Delete" }).click();
      const deleted = waitForApi(page, "DELETE", "category");
      await page.getByRole("dialog", { name: "Envelope is in use" }).getByRole("button", { name: "Delete" }).click();
      await deleted;
      await expect(byId(page, insertId)).toHaveCount(0);
      // The 25 went back to Available to Budget
      expect(await available()).toBe(before);
      const balanceTransfers = async () =>
        (await getJson(page, "envelope-transfer")).filter((t) => t.fromCategoryID === insertId && t.toCategoryID === 1);
      expect(await balanceTransfers()).toHaveLength(1);

      // Undo brings the envelope back and takes the 25 out of Available again
      await undoEnvelope(page, "Undo", "POST");
      await expect(page.getByRole("alert")).toHaveText("Undid: delete envelope");
      await expect(byId(page, insertId)).toContainText("Scratch Balance");
      expect(await available()).toBe(before - 25);
      expect(await balanceTransfers()).toHaveLength(0);
      expect(await envelope(page, insertId)).toMatchObject({ categoryName: "Scratch Balance", categoryDeleted: 0 });

      // Redo moves the balance again, with a new transfer
      await undoEnvelope(page, "Redo", "DELETE");
      await expect(page.getByRole("alert")).toHaveText("Redid: delete envelope");
      await expect(byId(page, insertId)).toHaveCount(0);
      expect(await available()).toBe(before);
      expect(await balanceTransfers()).toHaveLength(1);

      // The new transfer is the one undone next
      await undoEnvelope(page, "Undo", "POST");
      // The step deletes the transfer after the envelope's POST: wait for it to end
      await expect(page.getByRole("alert")).toHaveText("Undid: delete envelope");
      expect(await balanceTransfers()).toHaveLength(0);
      await undoEnvelope(page, "Redo", "DELETE");
      await expect(page.getByRole("alert")).toHaveText("Redid: delete envelope");
      expect(await available()).toBe(before);

      // Remove the transfers for the tests that follow (the envelope stays, deleted)
      const transfers = (await getJson(page, "envelope-transfer")).filter(
        (t) => t.toCategoryID === insertId || t.fromCategoryID === insertId,
      );
      expect(transfers).toHaveLength(2);
      for (const t of transfers)
        expect((await page.request.delete("/api/envelope-transfer", { data: { id: t.catTranID } })).ok()).toBe(true);
      expect(await available()).toBe(before);
    });
  });
});

test("Budget Config turns an envelope's budget and frequency into a monthly amount",{ tag: "@settings" }, async ({ page }) => {
  await page.goto("/settings/budget");
  const envelope = row(page, "Emergency Fund");
  const cell = (name) => envelope.locator(`[data-field="${name}"]`);
  await expect(cell("categoryBudgetFormula")).toHaveText("$100.00");
  await expect(cell("timeOpID")).toHaveText("Monthly");
  await expect(cell("monthlyBudget")).toHaveText("$100.00");
  await expect(page.getByText("$2,450.00")).toBeVisible();

  // A yearly budget counts a twelfth a month, here and in what is left to allocate
  await cell("timeOpID").dblclick();
  await cell("timeOpID").getByRole("combobox").click();
  await page.getByRole("option", { name: "Yearly", exact: true }).click();
  const saved = waitForApi(page, "PATCH", "category");
  await row(page, "Rent").getByRole("gridcell").first().click();
  await saved;
  await expect(cell("timeOpID")).toHaveText("Yearly");
  await expect(cell("monthlyBudget")).toHaveText("$8.33");
  await expect(page.getByText("$2,541.67")).toBeVisible();
  const stored = async () => (await getJson(page, "category")).find((category) => category.categoryName === "Emergency Fund");
  expect(await stored()).toMatchObject({ categoryBudget: 100, timeOpID: 1 });

  // Weekly: $100 a week is $433.33 a month
  await cell("timeOpID").dblclick();
  await cell("timeOpID").getByRole("combobox").click();
  await page.getByRole("option", { name: "Weekly", exact: true }).click();
  const savedWeekly = waitForApi(page, "PATCH", "category");
  await row(page, "Rent").getByRole("gridcell").first().click();
  await savedWeekly;
  await expect(cell("monthlyBudget")).toHaveText("$433.33");

  // Put it back for the other tests
  await send_patch(page, { categoryID: (await stored()).categoryID, timeOpID: 2 });
  await page.reload();
  await expect(cell("monthlyBudget")).toHaveText("$100.00");
  await expect(page.getByText("$2,450.00")).toBeVisible();
});

// Budget formulas in Budget Config: the budget is a formula (`=12.99*1.13`, or
// one that refers to other envelopes or the pay); the grid works it out and
// the result is saved as the budget. Each test puts its envelope back.
test.describe("Budget Config formulas", { tag: ["@settings", "@budget-formulas"] }, () => {
  const byId = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const budgetCell = (page, id) => byId(page, id).locator('[data-field="categoryBudgetFormula"]');
  const stored = async (page, id) => (await getJson(page, "category")).find((category) => category.categoryID === id);
  // Dining Out (ID 6) holds $120 and is sixth in the grid
  const DINING_OUT = 6;
  const formulaBar = (page) => page.getByRole("group", { name: /formula/i }).locator("[contenteditable]");

  async function openBudgetConfig(page) {
    await page.goto("/settings/budget");
    await expect(row(page, "Dining Out")).toBeVisible();
  }

  async function putBack(page) {
    await send_patch(page, { categoryID: DINING_OUT, categoryBudget: 120, categoryBudgetFormula: null });
  }

  // Internet (ID 4) is a tenth of Rent (ID 3) and Dining Out (ID 6) twice Internet:
  // a chain, stored as the grid saves it
  const REF = (id) => `REF(COLUMN("categoryBudgetFormula"), ROW(${id}))`;
  const CHAIN = [
    { categoryID: 4, categoryBudget: 120, categoryBudgetFormula: `=${REF(3)} / 10` },
    { categoryID: 6, categoryBudget: 240, categoryBudgetFormula: `=${REF(4)} * 2` },
  ];
  const original = [
    { categoryID: 3, categoryBudget: 1200, categoryBudgetFormula: null },
    { categoryID: 4, categoryBudget: 80, categoryBudgetFormula: null },
    { categoryID: 6, categoryBudget: 120, categoryBudgetFormula: null },
    { categoryID: 1, categoryBudget: 2100, timeOpID: 3 },
  ];
  const seed = async (page, rows) => {
    for (const data of rows) await send_patch(page, data);
  };
  const budgets = async (page, ...ids) =>
    Promise.all(ids.map(async (id) => (await stored(page, id)).categoryBudget));
  const expectBudgets = (page, ids, expected) =>
    expect.poll(() => budgets(page, ...ids), { message: `budgets of ${ids}` }).toEqual(expected);

  // Types into the formula bar for the cell, and commits with Enter
  async function typeInBar(page, id, text) {
    await budgetCell(page, id).click();
    await formulaBar(page).click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type(text);
  }

  test("a formula typed in the bar is saved with its result, and read back", async ({ page }) => {
    await openBudgetConfig(page);
    await typeInBar(page, DINING_OUT, "=12.99*1.13");
    // The bar shows what the formula comes to while it is typed
    await expect(page.getByRole("status")).toHaveText("= 14.6787");
    const saved = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await saved;
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$14.68");
    await expect(byId(page, DINING_OUT).locator('[data-field="monthlyBudget"]')).toHaveText("$14.68");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 14.68, categoryBudgetFormula: "=12.99*1.13" });

    // After a reload the cell shows the result and the bar the formula
    await page.reload();
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$14.68");
    await budgetCell(page, DINING_OUT).click();
    // A1 notation shows it spaced out
    await expect(formulaBar(page)).toHaveText("=12.99 * 1.13");

    // A typed number replaces the formula
    await typeInBar(page, DINING_OUT, "130");
    const replaced = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await replaced;
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 130, categoryBudgetFormula: null });

    // 0 is a budget too
    await typeInBar(page, DINING_OUT, "0");
    const zero = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await zero;
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 0, categoryBudgetFormula: null });
    await putBack(page);
  });

  test("a formula that doesn't work out to a number is refused", async ({ page }) => {
    await openBudgetConfig(page);
    await typeInBar(page, DINING_OUT, "=1/0");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("#DIV/0!");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 120, categoryBudgetFormula: null });
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$120.00");

    // Ranges are stored by position, so they are not offered
    await typeInBar(page, DINING_OUT, "=SUM(B2:B3)");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Ranges");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 120, categoryBudgetFormula: null });
  });

  test("the formula bar stays in view while the rows scroll", async ({ page }) => {
    // Short enough that the envelopes don't fit
    await page.setViewportSize({ width: 1986, height: 500 });
    await openBudgetConfig(page);
    const scroller = page.locator(".MuiDataGrid-virtualScroller");
    await scroller.hover();
    await page.mouse.wheel(0, 2000);
    await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await expect(formulaBar(page)).toBeInViewport();
    await expect(page.getByRole("columnheader", { name: /Budget$/ })).toBeInViewport();
  });

  test("an emptied budget or a lone = is refused, and NaN never shows", async ({ page }) => {
    await openBudgetConfig(page);
    await budgetCell(page, DINING_OUT).dblclick();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Backspace");
    await expect(budgetEditor(page)).toHaveText("");
    // Text that isn't a number stays as typed, and backspace takes it away
    await page.keyboard.type("ab");
    await expect(budgetEditor(page)).toHaveText("ab");
    await page.keyboard.press("Backspace");
    await expect(budgetEditor(page)).toHaveText("a");
    await page.keyboard.press("Backspace");
    await expect(budgetEditor(page)).toHaveText("");
    // An empty budget isn't saved: the row stays in edit mode
    await page.keyboard.press("Enter");
    await expect(byId(page, DINING_OUT)).toHaveClass(/MuiDataGrid-row--editing/);

    // A lone = is refused with a message
    await page.keyboard.type("=");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert")).toContainText("Type a formula after the =");
    await expect(byId(page, DINING_OUT)).not.toContainText("NaN");
    await page.keyboard.press("Escape");
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$120.00");
    await expect(byId(page, DINING_OUT).locator('[data-field="monthlyBudget"]')).toHaveText("$120.00");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 120, categoryBudgetFormula: null });
  });

  test("a reference is stored by the envelope's ID, and a click in the cell editor types one", async ({ page }) => {
    await openBudgetConfig(page);
    // Rent is row 2 and $1,200: a tenth of it
    await typeInBar(page, DINING_OUT, "=B2/10");
    const saved = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await saved;
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$120.00");
    const first = await stored(page, DINING_OUT);
    expect(first.categoryBudgetFormula).toContain("ROW(3)");

    // Editing in the cell: a click on Emergency Fund's budget (row 10) types B10
    await budgetCell(page, DINING_OUT).dblclick();
    const editor = budgetEditor(page);
    await editor.press("End");
    await page.keyboard.type(" + ");
    await budgetCell(page, 8).click();
    await expect(editor).toHaveText("=B2 / 10 + B10");
    await page.keyboard.type(" + 5");
    const savedAgain = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await savedAgain;
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$225.00");
    expect((await stored(page, DINING_OUT)).categoryBudget).toBe(225);
    await putBack(page);
  });

  test("a first = typed over a plain budget gets the formula editor at once", async ({ page }) => {
    await openBudgetConfig(page);
    // In a row being edited: the cell holds a number, and the = typed over it
    // is a formula straight away, so a click on Rent's budget (row 2) types B2
    await budgetCell(page, DINING_OUT).dblclick();
    await expect(budgetEditor(page)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("=");
    await budgetCell(page, 3).click();
    await expect(budgetEditor(page)).toHaveText("=B2");
    await page.keyboard.type("/12");
    const saved = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await saved;
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$100.00");
    expect((await stored(page, DINING_OUT)).categoryBudgetFormula).toContain("ROW(3)");
    await putBack(page);
    await page.reload();

    // Typing = on a cell that isn't being edited starts the row's edit with it
    await budgetCell(page, DINING_OUT).click();
    await page.keyboard.type("=12*2");
    await expect(budgetEditor(page)).toHaveText("=12*2");
    const typed = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await typed;
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 24, categoryBudgetFormula: "=12*2" });
    await putBack(page);
  });

  test("the sidebar's pay is clicked into a formula as PAYCHECK() and INCOME()", async ({ page }) => {
    await openBudgetConfig(page);
    await budgetCell(page, DINING_OUT).click();
    await formulaBar(page).click();
    await page.keyboard.press("Control+A");
    await page.keyboard.type("=");
    await page.getByText("Monthly Income").locator("xpath=following-sibling::*[1]").click();
    await page.keyboard.type("/50");
    await expect(formulaBar(page)).toHaveText("=INCOME()/50");
    const saved = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await saved;
    // $2,100 every two weeks is $4,550 a month
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 91, categoryBudgetFormula: "=INCOME()/50" });
    // The pay field was not changed or focused by the click
    await expect(page.getByLabel("Avg Paycheque")).toHaveValue("2100");

    await typeInBar(page, DINING_OUT, "=PAYCHECK()/20");
    const savedAgain = waitForApi(page, "PATCH", "category");
    await page.keyboard.press("Enter");
    await savedAgain;
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$105.00");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 105, categoryBudgetFormula: "=PAYCHECK()/20" });
    await putBack(page);
  });

  test("a formula edit is undone and redone from the top bar", async ({ page }) => {
    await openBudgetConfig(page);
    await typeInBar(page, DINING_OUT, "=12.99*1.13");
    await page.keyboard.press("Enter");
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$14.68");

    await undoRedo(page, "Undo", "PATCH", "category");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 120, categoryBudgetFormula: null });
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$120.00");
    await undoRedo(page, "Redo", "PATCH", "category");
    expect(await stored(page, DINING_OUT)).toMatchObject({ categoryBudget: 14.68, categoryBudgetFormula: "=12.99*1.13" });
    await expect(budgetCell(page, DINING_OUT)).toHaveText("$14.68");
    await putBack(page);
  });

  test("an edit saves the formulas that depend on it, and undo and redo put them all back", async ({ page }) => {
    await seed(page, CHAIN);
    await openBudgetConfig(page);
    await expect(budgetCell(page, 6)).toHaveText("$240.00");

    // Rent to $1,300: Internet follows, and Dining Out through Internet
    await budgetCell(page, 3).dblclick();
    await budgetEditor(page).press("ControlOrMeta+A");
    await page.keyboard.type("1300");
    await byId(page, 5).getByRole("gridcell").first().click();
    await expectBudgets(page, [3, 4, 6], [1300, 130, 260]);
    await expect(budgetCell(page, 6)).toHaveText("$260.00");
    await expect(byId(page, 6).locator('[data-field="monthlyBudget"]')).toHaveText("$260.00");

    // One step for all three
    await undoRedo(page, "Undo", "PATCH", "category");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit 3 envelopes");
    await expectBudgets(page, [3, 4, 6], [1200, 120, 240]);
    await expect(budgetCell(page, 6)).toHaveText("$240.00");
    await undoRedo(page, "Redo", "PATCH", "category");
    await expectBudgets(page, [3, 4, 6], [1300, 130, 260]);
    await expect(budgetCell(page, 6)).toHaveText("$260.00");
    await seed(page, original);
  });

  test("a pay change saves the INCOME() and PAYCHECK() formulas, as one undo step with the pay", async ({ page }) => {
    await seed(page, [
      { categoryID: 4, categoryBudget: 91, categoryBudgetFormula: "=INCOME()/50" },
      { categoryID: 6, categoryBudget: 105, categoryBudgetFormula: "=PAYCHECK()/20" },
    ]);
    await openBudgetConfig(page);
    await expect(budgetCell(page, 4)).toHaveText("$91.00");

    // $2,500 every two weeks is $5,416.67 a month
    const pay = page.getByLabel("Avg Paycheque");
    await pay.fill("2500");
    await pay.blur();
    await expectBudgets(page, [1, 4, 6], [2500, 108.33, 125]);
    await expect(budgetCell(page, 4)).toHaveText("$108.33");

    await undoRedo(page, "Undo", "PATCH", "category");
    await expect(page.getByRole("alert")).toHaveText("Undid: change pay and update 2 budgets");
    await expectBudgets(page, [1, 4, 6], [2100, 91, 105]);
    await expect(pay).toHaveValue("2100");
    await expect(budgetCell(page, 4)).toHaveText("$91.00");
    await undoRedo(page, "Redo", "PATCH", "category");
    await expectBudgets(page, [1, 4, 6], [2500, 108.33, 125]);
    // The sidebar starts its fields again from the saved pay
    await expect(pay).toHaveValue("2500");
    await expect(page.getByText("$5,416.67", { exact: true })).toBeVisible();

    // The frequency counts too: weekly $2,500 is $10,833.33 a month
    await page.getByRole("combobox", { name: "Frequency" }).click();
    await page.getByRole("option", { name: "Weekly", exact: true }).click();
    await expectBudgets(page, [4], [216.67]);
    await seed(page, original);
    await seed(page, [{ categoryID: 4, categoryBudget: 80, categoryBudgetFormula: null }]);
  });

  test("a stored budget that differs from its formula is fixed when the page opens, with no undo step", async ({ page }) => {
    await seed(page, [{ categoryID: 4, categoryBudget: 999, categoryBudgetFormula: "=INCOME()/50" }]);
    await page.goto("/settings/budget");
    await expect(page.getByRole("alert")).toHaveText("Updated 1 budget from its formula");
    await expectBudgets(page, [4], [91]);
    await expect(budgetCell(page, 4)).toHaveText("$91.00");
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
    await seed(page, original);
  });

  test("a formula that refers to an envelope that was deleted keeps its stored budget", async ({ page }) => {
    // A scratch envelope with no balance, so it can be deleted without a prompt
    const created = await page.request.post("/api/category", { data: { categoryName: "Scratch Ref", categoryBudget: 50, catGroupID: 4, timeOpID: 2 } });
    expect(created.ok()).toBe(true);
    const scratchID = (await created.json()).insertId;
    await seed(page, [{ categoryID: 4, categoryBudget: 100, categoryBudgetFormula: `=${REF(scratchID)} * 2` }]);
    await openBudgetConfig(page);
    await expect(budgetCell(page, 4)).toHaveText("$100.00");

    const deleted = waitForApi(page, "DELETE", "category");
    await byId(page, scratchID).getByRole("button", { name: "Delete" }).click();
    await deleted;
    await expect(budgetCell(page, 4)).toHaveText("#REF!");
    await expectBudgets(page, [4], [100]);
    // Monthly goes on from the stored budget, as Got Paid does
    await expect(byId(page, 4).locator('[data-field="monthlyBudget"]')).toHaveText("$100.00");

    // Undo brings the envelope back and the formula works again
    await undoRedo(page, "Undo", "POST", "category");
    await expect(budgetCell(page, 4)).toHaveText("$100.00");
    await seed(page, [{ categoryID: 4, categoryBudget: 80, categoryBudgetFormula: null }]);
    expect((await page.request.delete("/api/category", { data: { id: scratchID } })).ok()).toBe(true);
  });
});

async function send_patch(page, data) {
  const response = await page.request.fetch("/api/category", { method: "PATCH", data });
  expect(response.ok()).toBe(true);
}

// Budget Config's list view below 600px: envelope cards under group headings,
// edited in a dialog. The test leaves the data as it found it.
test.describe("Budget Config list view on a phone", { tag: "@settings" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  const cardNamed = (page, name) =>
    page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
  const stored = async (page, name) =>
    (await getJson(page, "category")).find((category) => category.categoryName === name);

  test("the dialog edits, adds and deletes envelopes, and undo works", async ({ page }) => {
    test.slow();
    await page.goto("/settings/budget");
    const fund = cardNamed(page, "Emergency Fund");
    await expect(fund).toContainText("$100.00");
    await expect(fund).toContainText("Monthly");
    await expect(page.getByRole("columnheader")).toHaveCount(0);

    // Edit: a yearly budget shows its monthly amount, in the dialog and on the card
    const original = await stored(page, "Emergency Fund");
    const editDialog = page.getByRole("dialog", { name: "Edit envelope" });
    await fund.tap();
    await expect(editDialog.getByRole("textbox", { name: "Name" })).toHaveValue("Emergency Fund");
    await editDialog.getByRole("textbox", { name: "Budget" }).fill("=1000+200");
    await editDialog.getByRole("combobox", { name: "Frequency" }).tap();
    await page.getByRole("option", { name: "Yearly", exact: true }).tap();
    await expect(editDialog).toContainText("$100.00 a month");
    const saved = waitForApi(page, "PATCH", "category");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(editDialog).toBeHidden();
    await expect(fund).toContainText("Yearly $1,200.00");
    expect(await stored(page, "Emergency Fund")).toMatchObject({ categoryBudget: 1200, timeOpID: 1 });

    await undoRedo(page, "Undo", "PATCH", "category");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit envelope");
    expect(await stored(page, "Emergency Fund")).toEqual(original);
    await expect(fund).not.toContainText("Yearly");

    // Add: a name is required, and the card lands in the chosen group
    await page.getByRole("button", { name: "Add Envelope" }).tap();
    const addDialog = page.getByRole("dialog", { name: "Add envelope" });
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await expect(addDialog.getByText("Enter a name")).toBeVisible();
    await addDialog.getByRole("textbox", { name: "Name" }).fill("Phone Savings");
    await addDialog.getByRole("textbox", { name: "Budget" }).fill("25");
    await addDialog.getByRole("combobox", { name: "Group" }).tap();
    await page.getByRole("option", { name: "Everyday" }).tap();
    const created = waitForApi(page, "POST", "category");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await created;
    await expect(addDialog).toBeHidden();
    const savings = cardNamed(page, "Phone Savings");
    await expect(savings).toContainText("$25.00");
    expect(await stored(page, "Phone Savings")).toMatchObject({ categoryBudget: 25, catGroupID: 4 });

    // Delete: it has no balance, so it goes at once. The cards can still move
    // as the refreshed rows arrive, and a tap then opens a neighbour
    await expect(async () => {
      if (await editDialog.isVisible()) await editDialog.getByRole("button", { name: "Cancel" }).tap();
      await savings.tap();
      await expect(editDialog.getByRole("textbox", { name: "Name" })).toHaveValue("Phone Savings", { timeout: 1000 });
    }).toPass();
    const deleted = waitForApi(page, "DELETE", "category");
    await editDialog.getByRole("button", { name: "Delete envelope" }).tap();
    await deleted;
    await expect(savings).toHaveCount(0);
    expect(await stored(page, "Phone Savings")).toBeUndefined();
  });

  test("the dialog keeps and shows a formula, and enters one", { tag: "@budget-formulas" }, async ({ page }) => {
    // Dining Out (ID 6) as a formula of the pay: $4,550 a month / 50
    await send_patch(page, { categoryID: 6, categoryBudget: 91, categoryBudgetFormula: "=INCOME()/50" });
    await page.goto("/settings/budget");
    const dining = cardNamed(page, "Dining Out");
    await expect(dining).toContainText("$91.00");
    const editDialog = page.getByRole("dialog", { name: "Edit envelope" });
    const budget = editDialog.getByRole("textbox", { name: "Budget" });

    // The field shows the formula and what it works out to; another change
    // keeps it
    await dining.tap();
    await expect(budget).toHaveValue("=INCOME()/50");
    await expect(editDialog).toContainText("= $91.00");
    await editDialog.getByRole("combobox", { name: "Frequency" }).tap();
    await page.getByRole("option", { name: "Yearly", exact: true }).tap();
    await expect(editDialog).toContainText("$7.58 a month");
    const kept = waitForApi(page, "PATCH", "category");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await kept;
    await expect(editDialog).toBeHidden();
    expect(await stored(page, "Dining Out")).toMatchObject({
      categoryBudget: 91,
      categoryBudgetFormula: "=INCOME()/50",
      timeOpID: 1,
    });

    // A typed formula is worked out as the grid does, PAYCHECK() included
    await dining.tap();
    await budget.fill("=PAYCHECK()/20");
    await expect(editDialog).toContainText("Worked out when you save");
    const typed = waitForApi(page, "PATCH", "category");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await typed;
    await expect(editDialog).toBeHidden();
    await expect(dining).toContainText("Yearly $105.00");
    expect(await stored(page, "Dining Out")).toMatchObject({ categoryBudget: 105, categoryBudgetFormula: "=PAYCHECK()/20" });

    // A lone = is refused, and the dialog says why
    await dining.tap();
    await budget.fill("=");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await expect(editDialog.getByRole("alert")).toContainText("Type a formula after the =");
    await expect(editDialog).not.toContainText("NaN");

    // A typed number replaces the formula
    await budget.fill("130");
    const replaced = waitForApi(page, "PATCH", "category");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await replaced;
    await expect(editDialog).toBeHidden();
    expect(await stored(page, "Dining Out")).toMatchObject({ categoryBudget: 130, categoryBudgetFormula: null });

    await send_patch(page, { categoryID: 6, categoryBudget: 120, categoryBudgetFormula: null, timeOpID: 2 });
  });
});

// Below 600px the Transactions grid shows cards (MUI X list view) and edits
// them in a full-screen dialog. Each test leaves the data as it found it.
test.describe("Transactions list view on a phone", { tag: "@transactions" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  const card = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const firstCard = (page) => page.getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
  const editDialog = (page) => page.getByRole("dialog", { name: "Edit transaction" });
  const addDialog = (page) => page.getByRole("dialog", { name: "Add transaction" });

  async function openCards(page) {
    await page.goto("/transactions");
    await expect(card(page, 31)).toBeVisible();
  }

  // A balance as a number: an account's from the list above the cards, an
  // envelope's from the envelope balances drawer
  async function balance(page, name) {
    let text;
    if (["Chequing", "Savings", "Cash"].includes(name)) text = await sidebarItem(page, name).innerText();
    else {
      await page.getByRole("button", { name: "Envelope balances" }).tap();
      text = await sidebarItem(page, name).innerText();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("heading", { name: "Envelopes" })).toBeHidden();
    }
    const [, sign, amount] = text.match(/(-?)\$([\d,]+\.\d\d)/);
    return Number(`${sign}${amount.replace(/,/g, "")}`);
  }

  const apiTransactions = async (page) => (await page.request.get("/api/transaction")).json();
  const apiTransaction = async (page, id) =>
    (await apiTransactions(page)).find((transaction) => transaction.transactionID === id);

  test("cards show the vendor or memo, amount, envelope, account and date, and mark pending ones", async ({ page }) => {
    await openCards(page);
    // No column headers and no selection checkboxes in list view
    await expect(page.getByRole("columnheader")).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);

    await expect(card(page, 31)).toContainText("Lakeside Bistro");
    await expect(card(page, 31)).toContainText("-$42.18");
    await expect(card(page, 31)).toContainText("Dec 19 · Dining Out · Chequing");
    await expect(card(page, 31)).toContainText("Pending");
    // No vendor: the memo is the title
    await expect(card(page, 15)).toContainText("December rent");
    await expect(card(page, 15)).toContainText("-$1,200.00");
    await expect(card(page, 15)).toContainText("Dec 1 · Rent · Chequing");
    await expect(card(page, 15)).not.toContainText("Pending");
    // A vendor and no memo
    await expect(card(page, 19)).toContainText("Northwind Internet");
    await expect(card(page, 19)).toContainText("Dec 5 · Internet · Chequing");
    // Newest first
    await expect(firstCard(page)).toContainText("Dec 19");
  });

  test("editing every field in the dialog saves it; the card and balances follow, and undo and redo work", async ({ page }) => {
    await openCards(page);
    const diningBefore = await balance(page, "Dining Out");
    const groceriesBefore = await balance(page, "Groceries");
    const original = await apiTransaction(page, 27);
    expect(original).toMatchObject({
      transactionAmt: -161.12,
      categoryID: 5,
      accountID: 1,
      vendorID: 1,
      transactionMemo: "Holiday baking",
      transactionPending: 0,
    });

    await card(page, 27).tap();
    const dialog = editDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("161.12");
    await expect(dialog.getByRole("button", { name: "Spent" })).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("combobox", { name: "Envelope" })).toHaveValue("Groceries");
    await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveValue("Chequing");
    await expect(dialog.getByRole("combobox", { name: "Vendor" })).toHaveValue("FreshMart");
    await expect(dialog.getByRole("textbox", { name: "Memo" })).toHaveValue("Holiday baking");
    await expect(dialog.getByRole("switch", { name: "Pending" })).not.toBeChecked();

    // The picker is a popover here; a phone that reports a coarse pointer
    // gets MUI's modal one instead, which also has an OK button
    await dialog.getByRole("button", { name: /Choose date/ }).tap();
    await page.getByRole("gridcell", { name: "18", exact: true }).tap();
    const ok = page.getByRole("button", { name: "OK" });
    if (await ok.isVisible()) await ok.tap();
    await expect(dialog.getByRole("spinbutton", { name: "Day" })).toHaveText("18");
    // Amounts take formulas, with the result as a hint
    await dialog.getByRole("textbox", { name: "Amount" }).fill("=-161.12-10");
    await expect(dialog.getByText("$171.12", { exact: true })).toBeVisible();
    await chooseOption(page, dialog, "Envelope", "Dining Out");
    await chooseOption(page, dialog, "Account", "Cash");
    await chooseOption(page, dialog, "Vendor", "Lakeside Bistro");
    await dialog.getByRole("textbox", { name: "Memo" }).fill("Edited on the phone");
    await dialog.getByRole("switch", { name: "Pending" }).check();

    const saved = waitForApi(page, "PATCH", "transaction");
    await dialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(dialog).toBeHidden();
    await expect(card(page, 27)).toContainText("Lakeside Bistro");
    await expect(card(page, 27)).toContainText("-$171.12");
    await expect(card(page, 27)).toContainText("Dec 18 · Dining Out · Cash");
    await expect(card(page, 27)).toContainText("Pending");
    expect(await apiTransaction(page, 27)).toMatchObject({
      transactionDate: "2022-12-18",
      transactionAmt: -171.12,
      categoryID: 6,
      accountID: 3,
      vendorID: 2,
      transactionMemo: "Edited on the phone",
      transactionPending: 1,
    });
    await expect.poll(() => balance(page, "Dining Out")).toBeCloseTo(diningBefore - 171.12, 2);
    await expect.poll(() => balance(page, "Groceries")).toBeCloseTo(groceriesBefore + 161.12, 2);

    await undoRedo(page, "Undo");
    await expect(card(page, 27)).toContainText("FreshMart");
    await expect(card(page, 27)).toContainText("-$161.12");
    await expect(card(page, 27)).toContainText("Dec 17 · Groceries · Chequing");
    await expect(card(page, 27)).not.toContainText("Pending");
    expect(await apiTransaction(page, 27)).toEqual(original);
    await expect.poll(() => balance(page, "Dining Out")).toBeCloseTo(diningBefore, 2);
    await expect.poll(() => balance(page, "Groceries")).toBeCloseTo(groceriesBefore, 2);

    await undoRedo(page, "Redo");
    await expect(card(page, 27)).toContainText("Dec 18 · Dining Out · Cash");
    expect(await apiTransaction(page, 27)).toMatchObject({ transactionAmt: -171.12, transactionMemo: "Edited on the phone" });

    await undoRedo(page, "Undo");
    expect(await apiTransaction(page, 27)).toEqual(original);
  });

  test("the vendor can be cleared or created from the dialog", async ({ page }) => {
    await openCards(page);
    const original = await apiTransaction(page, 27);

    await card(page, 27).tap();
    let dialog = editDialog(page);
    // Emptying the field clears the vendor
    await dialog.getByRole("combobox", { name: "Vendor" }).fill("");
    await expect(dialog.getByRole("combobox", { name: "Vendor" })).toHaveValue("");
    let saved = waitForApi(page, "PATCH", "transaction");
    await dialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    // With no vendor the memo is the title
    await expect(card(page, 27)).toContainText("Holiday baking");
    expect((await apiTransaction(page, 27)).vendorID).toBeNull();
    await undoRedo(page, "Undo");
    await expect(card(page, 27)).toContainText("FreshMart");
    expect(await apiTransaction(page, 27)).toEqual(original);

    // A name that isn't in the list is offered as "Add"
    await card(page, 27).tap();
    dialog = editDialog(page);
    await dialog.getByRole("combobox", { name: "Vendor" }).fill("Phone Bakery");
    const created = waitForApi(page, "POST", "vendor");
    // The list is re-rendered when the page's data refreshes, which can
    // detach the option between finding it and clicking it
    await expect(async () => {
      await page.getByRole("option", { name: 'Add "Phone Bakery"' }).click({ timeout: 2_000 });
    }).toPass();
    const { insertId } = await (await created).json();
    await expect(dialog.getByRole("combobox", { name: "Vendor" })).toHaveValue("Phone Bakery");
    saved = waitForApi(page, "PATCH", "transaction");
    await dialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(card(page, 27)).toContainText("Phone Bakery");
    expect((await apiTransaction(page, 27)).vendorID).toBe(insertId);
    await undoRedo(page, "Undo");
    expect(await apiTransaction(page, 27)).toEqual(original);
    // Leave the data as it was
    const removed = await page.request.fetch("/api/vendor", { method: "DELETE", data: { vendorID: insertId } });
    expect(removed.ok()).toBe(true);
  });

  test("the back button closes the dialog and stays on the page", async ({ page }) => {
    await page.goto("/");
    await page.goto("/transactions");
    await expect(card(page, 31)).toBeVisible();
    await card(page, 31).tap();
    await expect(editDialog(page)).toBeVisible();
    await page.goBack();
    await expect(editDialog(page)).toBeHidden();
    await expect(page).toHaveURL(/\/transactions$/);
    await expect(card(page, 31)).toBeVisible();

    // Closing it another way leaves no extra history entry: one Back leaves
    await card(page, 31).tap();
    await editDialog(page).getByRole("button", { name: "Cancel" }).tap();
    await expect(editDialog(page)).toBeHidden();
    await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.rowEditDialog))).toBe(false);
    await page.goBack();
    await expect(page).toHaveURL(/:\d+\/$/);
  });

  test("Cancel, and Save without a change, send nothing", async ({ page }) => {
    await openCards(page);
    const requests = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && request.url().includes("/api/transaction")) requests.push(request.method());
    });

    await card(page, 27).tap();
    await editDialog(page).getByRole("textbox", { name: "Memo" }).fill("Never saved");
    await editDialog(page).getByRole("button", { name: "Cancel" }).tap();
    await expect(editDialog(page)).toBeHidden();
    await expect(card(page, 27)).toContainText("FreshMart");

    await card(page, 27).tap();
    await expect(editDialog(page).getByRole("textbox", { name: "Memo" })).toHaveValue("Holiday baking");
    await editDialog(page).getByRole("button", { name: "Save" }).tap();
    await expect(editDialog(page)).toBeHidden();
    expect(requests).toEqual([]);
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  test("a new transaction is added from the dialog, and undo, redo and delete work", async ({ page }) => {
    await openCards(page);
    const cashBefore = await balance(page, "Cash");
    const diningBefore = await balance(page, "Dining Out");
    const before = (await apiTransactions(page)).length;

    await page.getByRole("button", { name: "add row" }).tap();
    const dialog = addDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Delete transaction" })).toHaveCount(0);
    await dialog.getByRole("textbox", { name: "Amount" }).fill("=-10-2.5");
    await chooseOption(page, dialog, "Envelope", "Dining Out");
    await chooseOption(page, dialog, "Account", "Cash");
    await dialog.getByRole("textbox", { name: "Memo" }).fill("Phone coffee");
    const created = waitForApi(page, "POST", "transaction");
    await dialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(dialog).toBeHidden();

    // Today (the 20th) is the newest date, so the card is first
    const added = card(page, insertId);
    await expect(added).toContainText("Phone coffee");
    await expect(added).toContainText("-$12.50");
    await expect(added).toContainText("Dec 20 · Dining Out · Cash");
    await expect(firstCard(page)).toHaveAttribute("data-id", String(insertId));
    expect((await apiTransactions(page)).length).toBe(before + 1);
    await expect.poll(() => balance(page, "Cash")).toBeCloseTo(cashBefore - 12.5, 2);
    await expect.poll(() => balance(page, "Dining Out")).toBeCloseTo(diningBefore - 12.5, 2);

    await undoRedo(page, "Undo", "DELETE");
    await expect(added).toHaveCount(0);
    expect((await apiTransactions(page)).length).toBe(before);
    await expect.poll(() => balance(page, "Cash")).toBeCloseTo(cashBefore, 2);
    await undoRedo(page, "Redo", "POST");
    await expect(added).toHaveCount(1);
    expect((await apiTransaction(page, insertId)).transactionMemo).toBe("Phone coffee");

    // Delete it from its own dialog
    await added.tap();
    const deleted = waitForApi(page, "DELETE", "transaction");
    await editDialog(page).getByRole("button", { name: "Delete transaction" }).tap();
    await deleted;
    await expect(editDialog(page)).toBeHidden();
    await expect(added).toHaveCount(0);
    expect((await apiTransactions(page)).length).toBe(before);
    await expect.poll(() => balance(page, "Cash")).toBeCloseTo(cashBefore, 2);
  });

  test("deleting from the dialog can be undone with the same ID", async ({ page }) => {
    await openCards(page);
    // A card on the first page (how many fit depends on the card height)
    const id = Number(
      await page.getByRole("grid").getByRole("row").filter({ has: page.getByRole("gridcell") }).nth(3).getAttribute("data-id"),
    );
    const original = await apiTransaction(page, id);
    await card(page, id).tap();
    const deleted = waitForApi(page, "DELETE", "transaction");
    await editDialog(page).getByRole("button", { name: "Delete transaction" }).tap();
    await deleted;
    await expect(card(page, id)).toHaveCount(0);
    expect(await apiTransaction(page, id)).toBeUndefined();

    await undoRedo(page, "Undo", "POST");
    await expect(card(page, id)).toBeVisible();
    expect(await apiTransaction(page, id)).toEqual(original);
  });

  test("a transaction that isn't valid keeps the dialog open and says why", async ({ page }) => {
    await openCards(page);
    const writes = [];
    page.on("request", (request) => {
      if (request.method() !== "GET" && request.url().includes("/api/transaction")) writes.push(request.method());
    });

    await page.getByRole("button", { name: "add row" }).tap();
    const dialog = addDialog(page);
    await dialog.getByRole("button", { name: "Save" }).tap();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Enter an amount that is not 0")).toBeVisible();
    await expect(dialog.getByText("Pick an envelope")).toBeVisible();
    // The account is the last one used
    await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveValue("Chequing");

    // A 0, a broken formula and plain text are no amount either
    for (const text of ["0", "=1+", "abc"]) {
      await dialog.getByRole("textbox", { name: "Amount" }).fill(text);
      await dialog.getByRole("button", { name: "Save" }).tap();
      await expect(dialog.getByText("Enter an amount that is not 0")).toBeVisible();
    }
    await dialog.getByRole("textbox", { name: "Amount" }).fill("-5");
    await expect(dialog.getByText("Enter an amount that is not 0")).toBeHidden();
    await chooseOption(page, dialog, "Envelope", "Dining Out");
    await expect(dialog.getByText("Pick an envelope")).toBeHidden();
    expect(writes).toEqual([]);

    // The amount has no sign: what happened says it, and a typed minus is spent
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("5");
    await dialog.getByRole("button", { name: "Received" }).tap();
    await dialog.getByRole("textbox", { name: "Amount" }).fill("-6");
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("6");
    await expect(dialog.getByRole("button", { name: "Spent" })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "Cancel" }).tap();
    await expect(dialog).toBeHidden();
    expect(writes).toEqual([]);
  });

  test("the sort menu orders the cards by date or amount", async ({ page }) => {
    await openCards(page);
    const sortBy = async (option) => {
      await page.getByRole("button", { name: "Sort" }).tap();
      await page.getByRole("menuitem", { name: option }).tap();
    };

    await sortBy("Amount, largest first");
    await expect(firstCard(page)).toContainText("$10,000.00");
    await sortBy("Amount, smallest first");
    await expect(firstCard(page)).toContainText("-$1,200.00");
    await sortBy("Date, oldest first");
    await expect(firstCard(page)).toContainText("Sep 1");
    await sortBy("Date, newest first");
    await expect(firstCard(page)).toContainText("Dec 19");
    await page.getByRole("button", { name: "Sort" }).tap();
    await expect(page.getByRole("menuitem", { name: "Date, newest first" })).toHaveClass(/Mui-selected/);
  });

  test("searching filters the cards", async ({ page }) => {
    await openCards(page);
    await page.getByRole("button", { name: "Search" }).tap();
    await page.getByRole("textbox", { name: "Search transactions" }).fill("Pending card");
    await expect(card(page, 31)).toBeVisible();
    await expect(card(page, 15)).toHaveCount(0);
    await expect(page.getByText(/of 1$/)).toBeVisible();
  });
});

// Envelope Transfer has the same list view below 600px: cards, and a dialog
// to add and edit. The test leaves the data as it found it.
test.describe("Envelope Transfer list view on a phone", { tag: "@envelope-transfer" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  const card = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const firstCard = (page) => page.getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
  const apiTransfers = async (page) => (await page.request.get("/api/envelope-transfer")).json();
  const apiTransfer = async (page, id) => (await apiTransfers(page)).find((transfer) => transfer.catTranID === id);

  test("cards show a transfer, and the dialog adds, edits and deletes one with undo", async ({ page }) => {
    test.slow();
    await page.goto("/envelope-transfer");
    await expect(firstCard(page)).toContainText("From ");
    // No column headers, no selection checkboxes and no bulk delete in list view
    await expect(page.getByRole("columnheader")).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    const before = await apiTransfers(page);
    const extra = before.find((transfer) => transfer.catTranExtra);
    if (extra) await expect(card(page, extra.catTranID)).toContainText("Extra");

    // Add: the rules are the grid's (an amount above 0, two different envelopes)
    await page.getByRole("button", { name: "Add row" }).tap();
    const addDialog = page.getByRole("dialog", { name: "Add transfer" });
    await expect(addDialog.getByRole("combobox", { name: "From envelope" })).toHaveValue("Available to Budget");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await expect(addDialog.getByText("Enter an amount above 0")).toBeVisible();
    await expect(addDialog.getByText("Pick an envelope")).toBeVisible();
    await addDialog.getByRole("textbox", { name: "Amount" }).fill("=10+2.5");
    await chooseOption(page, addDialog, "To envelope", "Available to Budget");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await expect(addDialog.getByText("Pick a different envelope")).toBeVisible();
    await chooseOption(page, addDialog, "To envelope", "Vacation");
    await addDialog.getByRole("textbox", { name: "Memo" }).fill("Phone transfer");
    const created = waitForApi(page, "POST", "envelope-transfer");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(addDialog).toBeHidden();

    // Today is the newest date, so the card is first
    const added = card(page, insertId);
    await expect(added).toContainText("Vacation");
    await expect(added).toContainText("$12.50");
    await expect(added).toContainText("Dec 20 · From Available to Budget · Phone transfer");
    await expect(firstCard(page)).toHaveAttribute("data-id", String(insertId));
    expect(await apiTransfer(page, insertId)).toMatchObject({
      catTranDate: "2022-12-20",
      catTranAmt: 12.5,
      fromCategoryID: 1,
      catTranMemo: "Phone transfer",
    });

    // Edit: a tapped card opens the dialog with its values
    await added.tap();
    const editDialog = page.getByRole("dialog", { name: "Edit transfer" });
    await expect(editDialog.getByRole("textbox", { name: "Memo" })).toHaveValue("Phone transfer");
    await editDialog.getByRole("textbox", { name: "Memo" }).fill("Phone transfer edited");
    await editDialog.getByRole("switch", { name: /Extra/ }).check();
    const saved = waitForApi(page, "PATCH", "envelope-transfer");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(added).toContainText("Phone transfer edited");
    await expect(added).toContainText("Extra");
    expect(Boolean((await apiTransfer(page, insertId)).catTranExtra)).toBe(true);
    await undoRedo(page, "Undo", "PATCH", "envelope-transfer");
    await expect(added).not.toContainText("edited");
    expect((await apiTransfer(page, insertId)).catTranMemo).toBe("Phone transfer");

    // Delete it from its own dialog; undo brings it back, redo removes it
    await added.tap();
    const deleted = waitForApi(page, "DELETE", "envelope-transfer");
    await editDialog.getByRole("button", { name: "Delete transfer" }).tap();
    await deleted;
    await expect(editDialog).toBeHidden();
    await expect(added).toHaveCount(0);
    await undoRedo(page, "Undo", "POST", "envelope-transfer");
    await expect(added).toHaveCount(1);
    await undoRedo(page, "Redo", "DELETE", "envelope-transfer");
    await expect(added).toHaveCount(0);
    expect(await apiTransfers(page)).toEqual(before);
  });
});

// Undo and redo from the Dashboard's grid (desktop): the history is the whole
// app's, so the top bar's buttons undo what the grid saved. The tests leave
// the data as they found it.
test.describe("Dashboard undo and redo", { tag: "@dashboard" }, () => {
  const envelope = async (page, id) => (await getJson(page, "category")).find((category) => category.categoryID === id);
  // By ID: a row being edited loses its text-based name
  const gridRow = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);

  test("an envelope's budget edited in the grid is undone and redone from the top bar", async ({ page }) => {
    await page.goto("/");
    const before = await envelope(page, 5);
    expect(before).toMatchObject({ categoryName: "Groceries", categoryBudget: 450 });
    const budget = gridRow(page, 5).locator('[data-field="categoryBudget"]');
    await expect(budget).toHaveText("$450.00");

    await budget.dblclick();
    await budget.getByRole("spinbutton").fill("500");
    // The grid takes the typed value after a short delay; saving sooner loses it
    await page.waitForTimeout(400);
    const saved = waitForApi(page, "PATCH", "category");
    await gridRow(page, 6).getByRole("gridcell").first().click();
    await saved;
    expect((await envelope(page, 5)).categoryBudget).toBe(500);

    await undoRedo(page, "Undo", "PATCH", "category");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit envelope");
    expect(await envelope(page, 5)).toEqual(before);
    await expect(budget).toHaveText("$450.00");

    await undoRedo(page, "Redo", "PATCH", "category");
    await expect(page.getByRole("alert")).toHaveText("Redid: edit envelope");
    expect((await envelope(page, 5)).categoryBudget).toBe(500);
    await expect(budget).toHaveText("$500.00");

    await undoRedo(page, "Undo", "PATCH", "category");
    expect(await envelope(page, 5)).toEqual(before);
  });

  test("a group renamed in the grid is undone and redone from the top bar", async ({ page }) => {
    await page.goto("/");
    const groupName = async () => (await getJson(page, "category/group")).find((group) => group.catGroupID === 3).catGroupName;
    expect(await groupName()).toBe("Housing");
    const name = gridRow(page, "group-3").locator('[data-field="Envelope"]');

    await name.dblclick();
    await name.getByRole("textbox").fill("Home");
    await page.waitForTimeout(400);
    const saved = waitForApi(page, "PATCH", "category/group");
    await gridRow(page, 6).getByRole("gridcell").first().click();
    await saved;
    expect(await groupName()).toBe("Home");

    await undoRedo(page, "Undo", "PATCH", "category/group");
    await expect(page.getByRole("alert")).toHaveText("Undid: edit group");
    expect(await groupName()).toBe("Housing");
    await expect(name).toHaveText("Housing");

    await undoRedo(page, "Redo", "PATCH", "category/group");
    await expect(page.getByRole("alert")).toHaveText("Redid: edit group");
    expect(await groupName()).toBe("Home");
    await expect(name).toHaveText("Home");

    await undoRedo(page, "Undo", "PATCH", "category/group");
    expect(await groupName()).toBe("Housing");
  });
});

// The Dashboard's list view below 600px: envelope cards under group headings,
// edited in a dialog. The test leaves the data as it found it.
test.describe("Dashboard list view on a phone", { tag: "@dashboard" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  const cardNamed = (page, name) =>
    page.getByRole("row").filter({ has: page.getByText(name, { exact: true }) });
  const apiEnvelope = async (page, name) =>
    (await (await page.request.get("/api/category")).json()).find((category) => category.categoryName === name);
  // A card's balance (its first amount) as a number, and an amount as the
  // cards show it. Earlier tests (Got Paid) may have moved money into an
  // envelope, so the tests read its balance instead of the seed's
  const balanceOf = async (card) => {
    await expect(card).toContainText("$");
    const [, amount, side] = (await card.textContent()).match(/\$([\d,]+\.\d\d)( over)?/);
    return Number(amount.replace(/,/g, "")) * (side ? -1 : 1);
  };
  // An envelope's own dialog, and its Edit
  const envelopeDialog = (page, name) => page.getByRole("dialog", { name, exact: true });
  const openEdit = async (page, name) => {
    await cardNamed(page, name).tap();
    await envelopeDialog(page, name).getByRole("button", { name: "Edit" }).tap();
  };
  const close = async (page, name) => {
    await envelopeDialog(page, name).getByRole("button", { name: "Close" }).tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  const money = (value) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });

  test("cards show the month, and the dialog edits, adds and deletes envelopes", async ({ page }) => {
    test.slow();
    await page.goto("/");
    const groceries = cardNamed(page, "Groceries");
    const balance = money(await balanceOf(groceries));
    await expect(groceries).toContainText(`${balance} left`);
    await expect(groceries).toContainText("Spent $300.00 this month");
    await expect(groceries.getByRole("progressbar", { name: /^\d+% left$/ })).toBeVisible();
    // The group's balance (Got Paid earlier fills the seed's -$640.00)
    await expect(cardNamed(page, "Housing")).toContainText(/-?\$[\d,]+\.\d\d/);
    await expect(cardNamed(page, "Available to Budget")).toContainText("Income $2,100.00");

    // Group headings and Available to Budget open nothing
    await cardNamed(page, "Housing").tap();
    await cardNamed(page, "Available to Budget").tap();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Edit: the budget saves and the card follows
    const original = await apiEnvelope(page, "Groceries");
    await openEdit(page, "Groceries");
    const editDialog = page.getByRole("dialog", { name: "Edit envelope" });
    await expect(editDialog.getByRole("textbox", { name: "Name" })).toHaveValue("Groceries");
    // An envelope with a balance can't be deleted
    await expect(editDialog.getByRole("button", { name: "Delete envelope" })).toHaveCount(0);
    await editDialog.getByRole("textbox", { name: "Budget" }).fill("=400+100");
    const saved = waitForApi(page, "PATCH", "category");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(editDialog).toBeHidden();
    await expect(envelopeDialog(page, "Groceries")).toContainText("of its $500.00 budget moved in");
    await close(page, "Groceries");
    expect((await apiEnvelope(page, "Groceries")).categoryBudget).toBe(500);
    await page.request.patch("/api/category", { data: { categoryID: original.categoryID, categoryBudget: original.categoryBudget } });

    // Add: the dialog asks for a group, and the card lands in it
    await page.getByRole("button", { name: "Add envelope" }).tap();
    const addDialog = page.getByRole("dialog", { name: "Add envelope" });
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await expect(addDialog.getByText("Enter a name")).toBeVisible();
    await expect(addDialog.getByText("Pick a group")).toBeVisible();
    await addDialog.getByRole("textbox", { name: "Name" }).fill("Phone Gifts");
    await addDialog.getByRole("textbox", { name: "Budget" }).fill("25");
    await addDialog.getByRole("combobox", { name: "Group" }).tap();
    await page.getByRole("option", { name: "Everyday" }).tap();
    const created = waitForApi(page, "POST", "category");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await created;
    await expect(addDialog).toBeHidden();
    const gifts = cardNamed(page, "Phone Gifts");
    await expect(gifts).toContainText("Nothing spent this month");
    expect(await apiEnvelope(page, "Phone Gifts")).toMatchObject({ categoryBudget: 25, catGroupID: 4 });

    // Delete: offered for an envelope with no balance
    // The cards can still move as the refreshed rows arrive, and a tap then
    // opens a neighbour: close it and tap again
    await expect(async () => {
      const other = page.getByRole("dialog").getByRole("button", { name: "Close" });
      if (await other.isVisible()) await other.tap();
      await gifts.tap();
      await expect(envelopeDialog(page, "Phone Gifts")).toBeVisible({ timeout: 1000 });
    }).toPass();
    await envelopeDialog(page, "Phone Gifts").getByRole("button", { name: "Edit" }).tap();
    const deleted = waitForApi(page, "DELETE", "category");
    await editDialog.getByRole("button", { name: "Delete envelope" }).tap();
    await deleted;
    await expect(gifts).toHaveCount(0);
    expect(await apiEnvelope(page, "Phone Gifts")).toBeUndefined();
  });

  test("Move money opens the transfer dialog for the envelope and saves it", async ({ page }) => {
    test.slow();
    await page.goto("/");
    const groceries = cardNamed(page, "Groceries");
    const before = await balanceOf(groceries);
    await groceries.tap();
    await envelopeDialog(page, "Groceries").getByRole("button", { name: "Move money" }).tap();

    // To is this envelope, From is Available to Budget; a full envelope has no amount
    const transferDialog = page.getByRole("dialog", { name: "Move money" });
    await expect(transferDialog.getByRole("combobox", { name: "To envelope" })).toHaveValue("Groceries");
    await expect(transferDialog.getByRole("combobox", { name: "From envelope" })).toHaveValue("Available to Budget");
    await expect(transferDialog.getByRole("textbox", { name: "Amount" })).toHaveValue("");
    await transferDialog.getByRole("button", { name: "Save" }).tap();
    await expect(transferDialog.getByText("Enter an amount above 0")).toBeVisible();

    await transferDialog.getByRole("textbox", { name: "Amount" }).fill("=30+10");
    const created = waitForApi(page, "POST", "envelope-transfer");
    await transferDialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(transferDialog).toBeHidden();

    // The envelope's balance follows, and the Dashboard's
    await expect(envelopeDialog(page, "Groceries")).toContainText(`${money(before + 40)} left`);
    await close(page, "Groceries");
    await expect(groceries).toContainText(money(before + 40));
    const transfer = (await (await page.request.get("/api/envelope-transfer")).json()).find((row) => row.catTranID === insertId);
    expect(transfer).toMatchObject({ catTranDate: "2022-12-20", catTranAmt: 40, fromCategoryID: 1 });

    // Leave the data as it was
    await page.request.delete("/api/envelope-transfer", { data: { id: insertId } });
  });

  test("envelope edits, adds and deletes in the dialog are undone from the top bar", async ({ page }) => {
    test.slow();
    await page.goto("/");
    const groceries = cardNamed(page, "Groceries");
    const original = await apiEnvelope(page, "Groceries");
    const editDialog = page.getByRole("dialog", { name: "Edit envelope" });
    const alert = page.getByRole("alert");

    await openEdit(page, "Groceries");
    await editDialog.getByRole("textbox", { name: "Budget" }).fill("500");
    const saved = waitForApi(page, "PATCH", "category");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await close(page, "Groceries");

    await undoRedo(page, "Undo", "PATCH", "category");
    await expect(alert).toHaveText("Undid: edit envelope");
    expect(await apiEnvelope(page, "Groceries")).toEqual(original);
    await undoRedo(page, "Redo", "PATCH", "category");
    await expect(alert).toHaveText("Redid: edit envelope");
    await undoRedo(page, "Undo", "PATCH", "category");

    // An added envelope, then deleted: undo brings it back under its ID
    await page.getByRole("button", { name: "Add envelope" }).tap();
    const addDialog = page.getByRole("dialog", { name: "Add envelope" });
    await addDialog.getByRole("textbox", { name: "Name" }).fill("Scratch Envelope");
    await addDialog.getByRole("combobox", { name: "Group" }).tap();
    await page.getByRole("option", { name: "Everyday" }).tap();
    const created = waitForApi(page, "POST", "category");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    const scratch = cardNamed(page, "Scratch Envelope");
    await expect(scratch).toHaveCount(1);
    await expect(async () => {
      const other = page.getByRole("dialog").getByRole("button", { name: "Close" });
      if (await other.isVisible()) await other.tap();
      await scratch.tap();
      await expect(envelopeDialog(page, "Scratch Envelope")).toBeVisible({ timeout: 1000 });
    }).toPass();
    await envelopeDialog(page, "Scratch Envelope").getByRole("button", { name: "Edit" }).tap();
    const deleted = waitForApi(page, "DELETE", "category");
    await editDialog.getByRole("button", { name: "Delete envelope" }).tap();
    await deleted;
    await expect(scratch).toHaveCount(0);

    // It comes back as a card: its own dialog, open before the delete, stays
    // closed once the refreshed rows have it again
    const refreshed = waitForApi(page, "GET", "dashboard");
    await undoRedo(page, "Undo", "POST", "category");
    await expect(alert).toHaveText("Undid: delete envelope");
    expect(await apiEnvelope(page, "Scratch Envelope")).toMatchObject({ categoryID: insertId, catGroupID: 4 });
    await refreshed;
    await page.waitForTimeout(500);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(scratch).toHaveCount(1);

    await undoRedo(page, "Undo", "DELETE", "category");
    await expect(alert).toHaveText("Undid: add envelope");
    expect(await apiEnvelope(page, "Scratch Envelope")).toBeUndefined();
    await expect(scratch).toHaveCount(0);
  });

  test("an open envelope deleted in another session closes, and stays closed when it comes back", async ({ page }) => {
    const envelope = { categoryName: "Elsewhere Envelope", categoryBudget: 0, catGroupID: 4 };
    const { insertId } = await (await page.request.post("/api/category", { data: envelope })).json();
    await page.goto("/");
    const card = cardNamed(page, "Elsewhere Envelope");
    await card.tap();
    await expect(envelopeDialog(page, "Elsewhere Envelope")).toBeVisible();

    await page.request.delete("/api/category", { data: { id: insertId } });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(card).toHaveCount(0);

    // The other session's undo
    await page.request.post("/api/category", { data: { ...envelope, categoryID: insertId } });
    await expect(card).toHaveCount(1);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.request.delete("/api/category", { data: { id: insertId } });
  });

  test("a tapped envelope opens with its transactions, takes a purchase, and back closes one dialog at a time", async ({ page }) => {
    await page.goto("/");
    await cardNamed(page, "Groceries").tap();
    const dialog = envelopeDialog(page, "Groceries");
    await expect(dialog).toContainText(/\$[\d,]+\.\d\d left/);
    await expect(dialog).toContainText("Spent $300.00 this month");
    const items = dialog.getByRole("list", { name: "Transactions" }).getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText("FreshMart");
    await expect(items.first()).toContainText("Dec 17 · Holiday baking");
    await expect(items.first()).toContainText("-$161.12");

    // The purchase starts with this envelope, and the list has it once saved
    await dialog.getByRole("button", { name: "Add purchase" }).tap();
    const form = page.getByRole("dialog", { name: "Add transaction" });
    await expect(form.getByRole("combobox", { name: "Envelope" })).toHaveValue("Groceries");
    await form.getByRole("textbox", { name: "Amount" }).fill("12.34");
    await form.getByRole("textbox", { name: "Memo" }).fill("Corner shop");
    const created = waitForApi(page, "POST", "transaction");
    await form.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(form).toBeHidden();
    await expect(items).toHaveCount(3);
    await expect(items.first()).toContainText("Corner shop");
    await expect(dialog).toContainText("Spent $312.34 this month");

    // The phone's back button closes the dialog on top, then the envelope
    await dialog.getByRole("button", { name: "Edit" }).tap();
    const editDialog = page.getByRole("dialog", { name: "Edit envelope" });
    await expect(editDialog).toBeVisible();
    await page.waitForTimeout(200);
    await page.goBack();
    await expect(editDialog).toBeHidden();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(cardNamed(page, "Groceries")).toBeVisible();

    await page.request.delete("/api/transaction", { data: { id: insertId } });
  });

  test("an overspent envelope says how much it is over, and Cover moves that in", async ({ page }) => {
    // Overspend Dining Out by exactly 6.88
    const [, envelopes] = await getJson(page, "dashboard?endDate=2022-12-20");
    const { Balance, categoryID } = envelopes.find((row) => row.Envelope === "Dining Out");
    const response = await page.request.post("/api/transaction", {
      data: { transactionDate: "2022-12-20", transactionAmt: -(Balance + 6.88).toFixed(2), categoryID, accountID: 1 },
    });
    const { insertId } = await response.json();
    await page.goto("/");
    const dining = cardNamed(page, "Dining Out");
    await expect(dining).toContainText("$6.88 over");
    await expect(dining.getByRole("progressbar")).toHaveCount(0);

    // Last month isn't covered from here: a move is dated today
    await page.getByRole("button", { name: "Previous month" }).tap();
    await expect(dining).toContainText("in November 2022");
    await expect(page.getByRole("button", { name: /^Cover/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Next month" }).tap();

    await page.getByRole("button", { name: "Cover $6.88 in Dining Out" }).tap();
    const dialog = page.getByRole("dialog", { name: "Move money" });
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("6.88");
    await expect(dialog.getByRole("combobox", { name: "To envelope" })).toHaveValue("Dining Out");
    await expect(dialog.getByText(/^\$[\d,.]+ left$/).first()).toBeVisible();
    const created = waitForApi(page, "POST", "envelope-transfer");
    await dialog.getByRole("button", { name: "Save" }).tap();
    const transfer = await (await created).json();
    await expect(page.getByRole("alert")).toHaveText("Moved $6.88. Dining Out has $0.00 left.");
    await expect(dining).toContainText("$0.00 left");
    await expect(dining.getByRole("button", { name: /^Cover/ })).toHaveCount(0);

    // Leave the data as it was
    await page.request.delete("/api/envelope-transfer", { data: { id: transfer.insertId } });
    await page.request.delete("/api/transaction", { data: { id: insertId } });
  });

  test("Move money is undone and redone from the top bar", async ({ page }) => {
    test.slow();
    await page.goto("/");
    const groceries = cardNamed(page, "Groceries");
    const before = await balanceOf(groceries);
    await groceries.tap();
    await envelopeDialog(page, "Groceries").getByRole("button", { name: "Move money" }).tap();
    const transferDialog = page.getByRole("dialog", { name: "Move money" });
    await transferDialog.getByRole("textbox", { name: "Amount" }).fill("40");
    const created = waitForApi(page, "POST", "envelope-transfer");
    await transferDialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(transferDialog).toBeHidden();
    await close(page, "Groceries");
    await expect(groceries).toContainText(money(before + 40));
    const transfers = async () => (await getJson(page, "envelope-transfer")).filter((row) => row.catTranID === insertId);

    await undoRedo(page, "Undo", "DELETE", "envelope-transfer");
    await expect(page.getByRole("alert")).toHaveText("Undid: add transfer");
    expect(await transfers()).toHaveLength(0);
    await expect(groceries).toContainText(money(before));

    await undoRedo(page, "Redo", "POST", "envelope-transfer");
    await expect(page.getByRole("alert")).toHaveText("Redid: add transfer");
    expect(await transfers()).toMatchObject([{ catTranAmt: 40, toCategoryID: 5 }]);
    await expect(groceries).toContainText(money(before + 40));

    await undoRedo(page, "Undo", "DELETE", "envelope-transfer");
    expect(await transfers()).toHaveLength(0);
  });
});

// The Dashboard's table has the same bar and Cover button as the cards
test("the Dashboard table shows what is left, and covers an overspent envelope", { tag: "@dashboard" }, async ({ page }) => {
  const [, envelopes] = await getJson(page, "dashboard?endDate=2022-12-20");
  const dining = envelopes.find((row) => row.Envelope === "Dining Out");
  const response = await page.request.post("/api/transaction", {
    data: { transactionDate: "2022-12-20", transactionAmt: -(dining.Balance + 20).toFixed(2), categoryID: dining.categoryID, accountID: 1 },
  });
  const { insertId } = await response.json();
  await page.goto("/");
  const row = (name) => page.getByRole("row").filter({ has: page.getByRole("gridcell", { name }) });
  await expect(row("Groceries").getByRole("progressbar", { name: /% left$/ })).toBeVisible();
  await expect(row("Dining Out")).toContainText("-$20.00");
  await page.getByRole("button", { name: "Cover $20.00 in Dining Out" }).click();
  const dialog = page.getByRole("dialog", { name: "Move money" });
  await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("20");
  const created = waitForApi(page, "POST", "envelope-transfer");
  await dialog.getByRole("button", { name: "Save" }).click();
  const transfer = await (await created).json();
  await expect(page.getByRole("alert")).toHaveText("Moved $20.00. Dining Out has $0.00 left.");

  // Its name opens it here too, in a window over the table
  await page.getByRole("button", { name: "Dining Out", exact: true }).click();
  const envelope = page.getByRole("dialog", { name: "Dining Out" });
  await expect(envelope).toContainText("$0.00 left");
  await envelope.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("dialog", { name: "Edit envelope" }).getByRole("textbox", { name: "Name" })).toHaveValue("Dining Out");
  await page.getByRole("button", { name: "Cancel" }).click();
  await envelope.getByRole("button", { name: "Close" }).click();
  await page.request.delete("/api/envelope-transfer", { data: { id: transfer.insertId } });
  await page.request.delete("/api/transaction", { data: { id: insertId } });
});

// Available to Budget can't cover itself: the user picks the envelope it comes from
test("Cover on Available to Budget asks which envelope to take it from", { tag: "@dashboard" }, async ({ page }) => {
  const rows = (await getJson(page, "dashboard?endDate=2022-12-20"))[1];
  const available = rows.find((row) => row.categoryID === 1);
  const groceries = rows.find((row) => row.Envelope === "Groceries");
  // Give out $50 more than there is
  const response = await page.request.post("/api/envelope-transfer", {
    data: {
      catTranDate: "2022-12-20",
      catTranAmt: Number((available.Balance + 50).toFixed(2)),
      fromCategoryID: 1,
      toCategoryID: groceries.categoryID,
    },
  });
  const { insertId } = await response.json();
  // ...and overspend Dining Out by $30, whatever the tests before left in it
  const dining = rows.find((row) => row.Envelope === "Dining Out");
  const spent = await page.request.post("/api/transaction", {
    data: { transactionDate: "2022-12-20", transactionAmt: -(dining.Balance + 30).toFixed(2), categoryID: dining.categoryID, accountID: 1 },
  });
  const { insertId: transactionID } = await spent.json();
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Move money" });
  const from = dialog.getByRole("combobox", { name: "From envelope" });
  // An overspent envelope asks too, now that Available to Budget has nothing
  await page.getByRole("button", { name: "Cover $30.00 in Dining Out" }).click();
  await expect(dialog.getByRole("combobox", { name: "To envelope" })).toHaveValue("Dining Out");
  await expect(from).toHaveValue("");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Cover $50.00 in Available to Budget" }).click();
  await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("50");
  await expect(dialog.getByRole("combobox", { name: "To envelope" })).toHaveValue("Available to Budget");
  await expect(from).toHaveValue("");
  await expect(dialog).toContainText("Pick an envelope with money to spare");

  // It isn't one of the choices, and saving without a choice says so
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Pick an envelope", { exact: true })).toBeVisible();
  await from.click();
  await expect(page.getByRole("option", { name: /^Groceries/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /^Available to Budget/ })).toHaveCount(0);
  await page.getByRole("option", { name: /^Groceries/ }).click();
  const created = waitForApi(page, "POST", "envelope-transfer");
  await dialog.getByRole("button", { name: "Save" }).click();
  const transfer = await (await created).json();
  await expect(page.getByRole("alert")).toHaveText("Moved $50.00. Available to Budget has $0.00 left.");
  await expect(page.getByRole("button", { name: /^Cover .* in Available to Budget$/ })).toHaveCount(0);

  // Leave the data as it was
  await page.request.delete("/api/envelope-transfer", { data: { id: transfer.insertId } });
  await page.request.delete("/api/envelope-transfer", { data: { id: insertId } });
  await page.request.delete("/api/transaction", { data: { id: transactionID } });
});

// The Net Worth entries' list view below 600px: item and amount cards, edited
// in a dialog. The test leaves the data as it found it.
test.describe("Net Worth list view on a phone", { tag: "@net-worth" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({
    viewport: { width: cover.width, height: cover.height },
    isMobile: true,
    hasTouch: true,
  });

  const card = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const firstCard = (page) => page.getByRole("row").filter({ has: page.getByRole("gridcell") }).first();
  const apiEntries = async (page) => getJson(page, "networth");

  test("cards show an entry, and the dialog adds, edits and deletes one with undo", async ({ page }) => {
    test.slow();
    await openNetWorth(page);
    await expect(firstCard(page)).toContainText("$");
    // No column headers in list view, and the page doesn't scroll sideways
    await expect(page.getByRole("columnheader")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const before = await apiEntries(page);

    // Add: the rules are the grid's (a numeric amount and an item)
    await page.getByRole("button", { name: "Add entry" }).tap();
    const addDialog = page.getByRole("dialog", { name: "Add entry" });
    await addDialog.getByRole("button", { name: "Save" }).tap();
    await expect(addDialog.getByText("Enter the amount as a number")).toBeVisible();
    await expect(addDialog.getByText("Pick an asset or liability")).toBeVisible();
    await addDialog.getByRole("textbox", { name: "Amount" }).fill("=8000/2");
    await chooseOption(page, addDialog, "Item", "Mortgage");
    await addDialog.getByRole("textbox", { name: "Memo" }).fill("Phone entry");
    const created = waitForApi(page, "POST", "networth");
    await addDialog.getByRole("button", { name: "Save" }).tap();
    const { insertId } = await (await created).json();
    await expect(addDialog).toBeHidden();

    // A liability is saved as what is owed; today is the newest date
    const added = card(page, insertId);
    await expect(added).toContainText("Mortgage");
    await expect(added).toContainText("-$4,000.00");
    await expect(added).toContainText("Dec 20 · Phone entry");
    await expect(added).toHaveClass(/\btint-success\b/);
    expect((await apiEntries(page)).find((entry) => entry.netWorthID === insertId)).toMatchObject({
      netWorthDate: "2022-12-20",
      netWorthAmt: -4000,
      netWorthMemo: "Phone entry",
    });

    // Edit: a tapped card opens the dialog; the amount is signed by the item
    await added.tap();
    const editDialog = page.getByRole("dialog", { name: "Edit entry" });
    await expect(editDialog.getByRole("textbox", { name: "Memo" })).toHaveValue("Phone entry");
    await editDialog.getByRole("textbox", { name: "Amount" }).fill("4500");
    const saved = waitForApi(page, "PATCH", "networth");
    await editDialog.getByRole("button", { name: "Save" }).tap();
    await saved;
    await expect(editDialog).toBeHidden();
    await expect(added).toContainText("-$4,500.00");
    await undoRedo(page, "Undo", "PATCH", "networth");
    await expect(added).toContainText("-$4,000.00");

    // Delete it from its own dialog; undo brings it back, redo removes it
    await added.tap();
    const deleted = waitForApi(page, "DELETE", "networth");
    await editDialog.getByRole("button", { name: "Delete entry" }).tap();
    await deleted;
    await expect(added).toHaveCount(0);
    await undoRedo(page, "Undo", "POST", "networth");
    await expect(added).toHaveCount(1);
    await undoRedo(page, "Redo", "DELETE", "networth");
    await expect(added).toHaveCount(0);
    expect(await apiEntries(page)).toEqual(before);
  });

  test("searching filters the cards by item", async ({ page }) => {
    await openNetWorth(page);
    await expect(firstCard(page)).toContainText("$");
    await page.getByRole("button", { name: "Search" }).tap();
    await page.getByRole("textbox", { name: "Search entries" }).fill("Mortgage");
    const cards = page.getByRole("row").filter({ has: page.getByRole("gridcell") });
    await expect(cards.first()).toContainText("Mortgage");
    for (const text of await cards.allTextContents()) expect(text).toContain("Mortgage");
  });
});

// The assistant's changes (the mock model: "add vendor <name>" and "delete
// vendor <id>" call create_vendor and delete_vendor). Each changes the data
// through the same queries as the API, behind Approve unless the setting is off.
test.describe("assistant changes", { tag: "@assistant" }, () => {
  const panel = (page) => page.getByRole("complementary", { name: "Assistant" });
  const vendorRow = (page, name) => page.getByRole("row", { name: new RegExp(name) });
  const vendors = async (page) => (await getJson(page, "vendor")).filter((vendor) => !vendor.vendorDeleted);
  const vendorID = async (page, name) => (await vendors(page)).find((vendor) => vendor.vendorName === name)?.vendorID;
  const ask = async (page, text) => {
    await panel(page).getByRole("textbox").fill(text);
    await panel(page).getByRole("textbox").press("Enter");
  };
  // The Vendors settings page with the assistant open beside it
  const open = async (page) => {
    await page.goto("/settings/vendors");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(panel(page)).toBeVisible();
  };
  const setAskFirst = async (page, wanted) => {
    await panel(page).getByRole("button", { name: "Assistant settings" }).click();
    const item = page.getByRole("menuitemcheckbox", { name: "Ask before changes" });
    if ((await item.getAttribute("aria-checked")) === String(wanted)) return page.keyboard.press("Escape");
    const saved = waitForApi(page, "PATCH", "assistant/settings");
    await item.click();
    await saved;
  };

  test("a change waits for Approve, shows what it does, and the open page updates", async ({ page }) => {
    await open(page);
    await ask(page, "add vendor Assistant Vendor");
    await expect(panel(page).getByText("Add the vendor Assistant Vendor", { exact: true })).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Approve" })).toBeVisible();
    // The raw arguments stay collapsed, and nothing changed yet
    await expect(panel(page).getByText("vendorName")).toBeHidden();
    expect(await vendorID(page, "Assistant Vendor")).toBeUndefined();

    await panel(page).getByRole("button", { name: "Approve" }).click();
    await expect(panel(page).getByText("Done, the change was made.")).toBeVisible();
    // The grid of this very tab got the SSE event
    await expect(vendorRow(page, "Assistant Vendor")).toBeVisible();
    const id = await vendorID(page, "Assistant Vendor");
    expect(id).toBeDefined();

    // A delete asks too
    await ask(page, `delete vendor ${id}`);
    await expect(panel(page).getByText(`Delete vendor ${id}`, { exact: true })).toBeVisible();
    await panel(page).getByRole("button", { name: "Approve" }).click();
    await expect(vendorRow(page, "Assistant Vendor")).toHaveCount(0);
    expect(await vendorID(page, "Assistant Vendor")).toBeUndefined();
  });

  test("Deny changes nothing", async ({ page }) => {
    await open(page);
    await ask(page, "add vendor Denied Vendor");
    await panel(page).getByRole("button", { name: "Deny" }).click();
    await expect(panel(page).getByText("Okay, I did not change anything.")).toBeVisible();
    await expect(vendorRow(page, "Denied Vendor")).toHaveCount(0);
    expect(await vendorID(page, "Denied Vendor")).toBeUndefined();
  });

  test("several waiting changes are denied or approved all at once", async ({ page }) => {
    await open(page);
    const bar = panel(page).getByRole("alert").filter({ hasText: "changes waiting" });

    await ask(page, "add vendors Batch One and Batch Two");
    await expect(bar).toHaveText(/2 changes waiting/);
    // Just above the composer, where it stays in sight
    const [barBox, input] = await Promise.all([bar.boundingBox(), panel(page).getByRole("textbox").boundingBox()]);
    expect(barBox.y + barBox.height).toBeLessThanOrEqual(input.y);
    await bar.getByRole("button", { name: "Deny all" }).click();
    await expect(panel(page).getByText("Okay, I did not change anything.")).toBeVisible();
    await expect(bar).toHaveCount(0);
    expect(await vendorID(page, "Batch One")).toBeUndefined();

    await ask(page, "add vendors Batch Three and Batch Four");
    await bar.getByRole("button", { name: "Approve all" }).click();
    await expect(panel(page).getByText("Done, the change was made.")).toBeVisible();
    await expect(vendorRow(page, "Batch Three")).toBeVisible();
    await expect(vendorRow(page, "Batch Four")).toBeVisible();
    await expect(bar).toHaveCount(0);

    // Leave the vendors as they were
    for (const name of ["Batch Three", "Batch Four"]) {
      const response = await page.request.delete("/api/vendor", { data: { vendorID: await vendorID(page, name) } });
      expect(response.ok()).toBe(true);
    }
  });

  test("with Ask before changes off, the change happens without a card", async ({ page }) => {
    await open(page);
    await setAskFirst(page, false);
    expect((await getJson(page, "assistant")).approval).toBe("allow");

    await ask(page, "add vendor Allowed Vendor");
    await expect(panel(page).getByText("Done, the change was made.")).toBeVisible();
    await expect(panel(page).getByRole("button", { name: "Approve" })).toHaveCount(0);
    await expect(vendorRow(page, "Allowed Vendor")).toBeVisible();

    await ask(page, `delete vendor ${await vendorID(page, "Allowed Vendor")}`);
    await expect(vendorRow(page, "Allowed Vendor")).toHaveCount(0);

    // The setting is kept on the server and shown again after a reload
    await page.reload();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await panel(page).getByRole("button", { name: "Assistant settings" }).click();
    await expect(page.getByRole("menuitemcheckbox", { name: "Ask before changes" })).toHaveAttribute("aria-checked", "false");
    await page.keyboard.press("Escape");
    await setAskFirst(page, true);
    expect((await getJson(page, "assistant")).approval).toBe("ask");
  });

  // An import is one card with totals worked out from its rows, one change
  // (two transactions, one at a new vendor) and one undo step
  test("an import shows its totals, adds the rows and is undone in one step", async ({ page }) => {
    await open(page);
    await ask(page, "import 2 transactions");
    await expect(
      panel(page).getByText("Import 2 transactions (2 transactions, $100.00 in, $12.50 out, Dec 19)", { exact: true }),
    ).toBeVisible();
    expect(await vendorID(page, "Imported Vendor")).toBeUndefined();
    await panel(page).getByRole("button", { name: "Approve" }).click();
    await expect(panel(page).getByText("Done, the change was made.")).toBeVisible();

    // Moving between pages keeps the undo history; the new rows are on Transactions
    await page.getByRole("link", { name: "Transactions" }).first().click();
    const imported = (vendor, amount) =>
      page.getByRole("row").filter({ hasText: "Dec 19, 2022" }).filter({ hasText: vendor }).filter({ hasText: amount });
    await expect(imported("FreshMart", "12.50")).toHaveCount(1);
    await expect(imported("Imported Vendor", "100.00")).toHaveCount(1);

    // One Undo removes both
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(imported("FreshMart", "12.50")).toHaveCount(0);
    await expect(imported("Imported Vendor", "100.00")).toHaveCount(0);

    // The vendor the import created stays; remove it to leave the data as it was
    const response = await page.request.delete("/api/vendor", { data: { vendorID: await vendorID(page, "Imported Vendor") } });
    expect(response.ok()).toBe(true);
  });
});

// The MCP server's real OAuth flow, with the MCP SDK's own client: it is
// turned away (401), registers itself, and the signed-in page approves it on
// the consent screen. The token then lists the tools, calls one, shows up
// under Settings > Connected apps, and Revoke ends its refresh token.
// Settings > Users (docs/plans/login-and-users.md): someone joins by an
// invite link, a reset link replaces their passkey, and removing them signs
// them out. Each person has their own browser context and virtual
// authenticator; the test user's saved passkey isn't touched.
async function newPerson(browser) {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(TEST_NOW));
  const authenticator = await addVirtualAuthenticator(page);
  return { context, page, authenticator };
}

// Makes a link in Settings > Users and reads it from the dialog (shown once)
async function makeLink(page, open, { email } = {}) {
  await open();
  if (email) await page.getByLabel("Their email or username").fill(email);
  await page.getByRole("button", { name: "Make link" }).click();
  const url = await page.getByRole("textbox", { name: "Link" }).inputValue();
  await expect(page.getByText(/It works once, until/)).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  return url;
}

test("an invite link adds a member, a reset link replaces their passkey and removing them signs them out", { tag: ["@settings", "@login"] }, async ({ page, browser }) => {
  test.slow();
  const SAM = "sam@example.com";
  await page.goto("/settings/users");
  await expect(page.getByText(`${TEST_USER_EMAIL} (you)`)).toBeVisible();

  const inviteUrl = await makeLink(page, () => page.getByRole("button", { name: "Invite someone" }).click(), {
    email: SAM,
  });
  expect(new URL(inviteUrl).pathname).toBe("/link");
  await expect(page.getByText(`Invite for ${SAM}`)).toBeVisible();

  // Sam opens it in their own browser and makes a passkey
  const laptop = await newPerson(browser);
  const phone = await newPerson(browser);
  try {
    await laptop.page.goto(inviteUrl);
    await expect(laptop.page.getByRole("heading", { name: "Join the household's budget" })).toBeVisible();
    await expect(laptop.page.getByText(`invited you. Make your own account as ${SAM}`)).toBeVisible();
    // The token left the address bar
    await expect(laptop.page).toHaveURL(/\/link$/);
    await laptop.page.getByRole("button", { name: "Create passkey" }).click();
    await expect(laptop.page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    const signedInAs = await laptop.context.request.get(`http://localhost:${BACKEND_PORT}/api/user`);
    expect((await signedInAs.json())[0].userEmail).toBe(SAM);

    // The link works once
    const reused = await laptop.context.newPage();
    await reused.goto(inviteUrl);
    await expect(reused.getByRole("heading", { name: "This link was already used." })).toBeVisible();
    await reused.close();

    // The household lists Sam; the invite is no longer open
    await page.reload();
    await expect(page.getByRole("listitem").filter({ hasText: SAM })).toContainText(
      "Joined Dec 20, 2022 · 1 passkey · last sign-in Dec 20, 2022",
    );
    await expect(page.getByText("No open links.")).toBeVisible();

    // A reset link: Sam's new phone gets a passkey, the laptop's stops working
    const resetUrl = await makeLink(page, () =>
      page.getByRole("button", { name: `Reset link for ${SAM}` }).click(),
    );
    await expect(page.getByText(`Reset link for ${SAM}`, { exact: true })).toBeVisible();
    await phone.page.goto(resetUrl);
    await expect(phone.page.getByRole("heading", { name: `A new passkey for ${SAM}` })).toBeVisible();
    await expect(phone.page.getByText("connected apps (Claude Code, ...) must connect again")).toBeVisible();
    await phone.page.getByRole("button", { name: "Create passkey" }).click();
    await expect(phone.page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    // The laptop was signed out (its event stream was closed too, which opens
    // the sign-in dialog by itself a little later; a reload doesn't wait for
    // that); its own passkey is refused when the sign-in screen tries it
    await laptop.page.reload();
    await expect(laptop.page.getByRole("heading", { name: SIGN_IN_HEADING })).toBeVisible();
    await expect(laptop.page.getByText("Passkey not recognised")).toBeVisible();

    // An open invite can be cancelled
    await makeLink(page, () => page.getByRole("button", { name: "Invite someone" }).click(), {
      email: "pat@example.com",
    });
    await page.getByRole("button", { name: "Cancel the link for pat@example.com" }).click();
    await expect(page.getByText("No open links.")).toBeVisible();

    // Removing Sam signs the phone out
    await page.getByRole("button", { name: `Remove ${SAM}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: SAM })).toHaveCount(0);
    await phone.page.reload();
    await expect(phone.page.getByRole("heading", { name: SIGN_IN_HEADING })).toBeVisible();
  } finally {
    await laptop.context.close();
    await phone.context.close();
  }
});

// After a restore at another address nobody's passkey works there, so whoever
// restored gets a code that makes a new one (docs/features/device-backups.md,
// "Another address"). The test saves a code as the restore does, for a tab
// that kept it; Sam, whose passkey is lost, is the one who picks their name.
test("after a restore at another address, whoever restored makes a new passkey with their code", { tag: ["@settings", "@login"] }, async ({ page, browser }) => {
  test.slow();
  const SAM = "sam@example.com";
  const code = "c".repeat(43);
  const codeFile = path.join(STATUS_DIR, "restore-code.json");
  const saveCode = (expires) =>
    fs.writeFileSync(
      codeFile,
      JSON.stringify({ hash: crypto.createHash("sha256").update(code).digest("hex"), expires }),
    );
  const invite = await page.request.post("/api/users/invites", { data: { userEmail: SAM } });
  const { token } = await invite.json();
  const old = await newPerson(browser);
  const { context, page: tab } = await newPerson(browser);
  const people = (data) => context.request.post("/api/restored/people", { data });
  try {
    await old.page.goto(`/link#${token}`);
    await old.page.getByRole("button", { name: "Create passkey" }).click();
    await expect(old.page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    // Too old, then wrong: refused
    saveCode("2022-01-01T00:00:00Z");
    expect((await people({ code })).status()).toBe(410);
    saveCode("2100-01-01T00:00:00Z");
    expect((await people({ code: "d".repeat(43) })).status()).toBe(410);
    expect((await context.request.post("/api/restored/link", { data: { code, userID: 999999 } })).status()).toBe(404);

    // The tab that restored offers both ways in; the passkey it has is tried
    // only when asked
    await tab.addInitScript((value) => {
      if (!sessionStorage.getItem("added")) sessionStorage.setItem("restoreCode", value);
      sessionStorage.setItem("added", "1");
    }, code);
    await tab.goto("/");
    await expect(tab.getByRole("heading", { name: "Your budget is back 🎉" })).toBeVisible();
    await tab.getByRole("button", { name: "Sign in with your passkey" }).click();
    await expect(tab.getByRole("heading", { name: SIGN_IN_HEADING })).toBeVisible();
    await tab.getByRole("button", { name: "I'm at a new address" }).click();
    await tab.getByRole("button", { name: "I'm at a new address" }).click();
    await expect(tab.getByRole("heading", { name: "Who are you?" })).toBeVisible();
    await expect(tab.getByRole("button", { name: TEST_USER_EMAIL })).toBeVisible();
    await tab.getByRole("button", { name: SAM }).click();
    await expect(tab.getByRole("heading", { name: `A new passkey for ${SAM}` })).toBeVisible();
    await expect(tab.getByText("It works at this address")).toBeVisible();

    // Left before making it, the code still works
    await tab.goto("/");
    await tab.getByRole("button", { name: "I'm at a new address" }).click();
    await tab.getByRole("button", { name: SAM }).click();
    await tab.getByRole("button", { name: "Create passkey" }).click();
    await expect(tab.getByRole("heading", { name: "December 2022" })).toBeVisible();
    expect((await (await context.request.get("/api/user")).json())[0].userEmail).toBe(SAM);

    // Used up
    expect(fs.existsSync(codeFile)).toBe(false);
    expect((await people({ code })).status()).toBe(410);
    expect(await tab.evaluate(() => sessionStorage.getItem("restoreCode"))).toBeNull();
  } finally {
    fs.rmSync(codeFile, { force: true });
    const sam = (await getJson(page, "users")).find((user) => user.userEmail === SAM);
    if (sam) await page.request.delete(`/api/users/${sam.userID}`);
    await old.context.close();
    await context.close();
  }
});

// Your passkeys: the test user adds one with a second virtual authenticator
// (the saved passkey is left alone), signs in with it elsewhere, renames it
// and removes it, which signs that device out
test("a passkey added under Your passkeys signs in, is renamed, and removing it signs its device out", { tag: "@settings" }, async ({ page, browser }) => {
  test.slow();
  const authenticator = await addVirtualAuthenticator(page);
  await page.goto("/settings/users");
  const yours = page.getByRole("list", { name: "Your passkeys" });
  await expect(yours.getByRole("button", { name: "Remove Passkey" })).toBeDisabled();

  await page.getByRole("button", { name: "Add a passkey" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Work laptop");
  await page.getByRole("dialog").getByRole("button", { name: "Create passkey" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(yours.getByRole("listitem")).toHaveCount(2);
  await expect(yours.getByRole("listitem").filter({ hasText: "Work laptop" })).toContainText("Added Dec 20, 2022");
  // With two, either can be removed
  await expect(yours.getByRole("button", { name: "Remove Passkey" })).toBeEnabled();

  // The new passkey signs in on another device by itself
  const { credentials } = await authenticator.cdp.send("WebAuthn.getCredentials", {
    authenticatorId: authenticator.authenticatorId,
  });
  const laptop = await newPerson(browser);
  try {
    await laptop.authenticator.cdp.send("WebAuthn.addCredential", {
      authenticatorId: laptop.authenticator.authenticatorId,
      credential: credentials[0],
    });
    await signIn(laptop.page, () => laptop.page.goto("/"));
    await expect(laptop.page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    // Renamed
    await page.getByRole("button", { name: "Rename Work laptop" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Old laptop");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(yours.getByRole("listitem").filter({ hasText: "Old laptop" })).toBeVisible();

    // Removed: the laptop is signed out, and the passkey no longer signs in
    await page.getByRole("button", { name: "Remove Old laptop" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(yours.getByRole("listitem")).toHaveCount(1);
    await expect(yours.getByRole("button", { name: "Remove Passkey" })).toBeDisabled();
    await laptop.page.reload();
    await expect(laptop.page.getByRole("heading", { name: SIGN_IN_HEADING })).toBeVisible();
    await expect(laptop.page.getByText("Passkey not recognised")).toBeVisible();
  } finally {
    await laptop.context.close();
  }
});

// Sign in with another device (docs/features/sign-in-with-another-device.md):
// the new device shows a QR code, the signed-in one approves it with the saved
// passkey and shows the code to type. Each has an address of its own, which
// the server compares.
async function newDevice(browser, { address, viewport }) {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { "x-forwarded-for": address },
    viewport,
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(TEST_NOW));
  const authenticator = await addVirtualAuthenticator(page);
  await page.goto("/");
  const started = page.waitForResponse((response) => response.url().endsWith("/api/device-sign-in/start"));
  await page.getByRole("button", { name: "Sign in with another device" }).click();
  const request = await (await started).json();
  await expect(page.getByRole("img", { name: "QR code to scan with your other device" })).toBeVisible();
  return { context, page, authenticator, request };
}

const PHONE = { width: 480, height: 1120 };
const typeCode = async (page, code) => {
  await page.getByLabel("Code from your other device").fill(code);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
};
const shownCode = async (page) => {
  await expect(page.getByRole("heading", { name: "Type this on the other device" })).toBeVisible();
  return (await page.getByText(/^\d{3} \d{3}$/).textContent()).replace(" ", "");
};

test("a phone signs in a new phone, which saves its own passkey, and 'not me' undoes both", { tag: ["@settings", "@login"] }, async ({ page, browser }) => {
  test.slow();
  await page.setViewportSize(PHONE);
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.5" });
  const authenticator = await addSavedPasskey(page);
  const phone = await newDevice(browser, { address: "203.0.113.5", viewport: PHONE });
  try {
    // A code before the other device has said yes doesn't use the request up
    await typeCode(phone.page, "123456");
    await expect(phone.page.getByText("Answer on your other device first.")).toBeVisible();

    await page.goto(`/approve#${phone.request.id}`);
    await expect(page.getByRole("heading", { name: `Sign in another device as ${TEST_USER_EMAIL}?` })).toBeVisible();
    await expect(page).toHaveURL(/\/approve$/);
    await expect(page.getByText("Same internet connection as this device")).toBeVisible();
    await page.getByRole("button", { name: "It's my device" }).click();
    const code = await shownCode(page);
    await savePasskey(authenticator);

    await typeCode(phone.page, code === "000000" ? "111111" : "000000");
    await expect(phone.page.getByText("That code isn't right.")).toBeVisible();
    await typeCode(phone.page, code);
    await expect(phone.page.getByRole("heading", { name: "You're signed in" })).toBeVisible();
    await phone.page.getByRole("button", { name: "Set it up" }).click();
    await expect(phone.page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    // The passkey signs the new phone in by itself from now on
    // (left first: every answer still on its way would set the cookie again)
    await phone.page.goto("about:blank");
    await phone.context.clearCookies();
    await signIn(phone.page, () => phone.page.goto("/"));

    await expect(page.getByRole("heading", { name: "The other device is signed in" })).toBeVisible();
    await page.getByRole("button", { name: "Not me, sign it out" }).click();
    await expect(page.getByRole("heading", { name: "Signed out" })).toBeVisible();
    await phone.page.reload();
    await expect(phone.page.getByRole("heading", { name: SIGN_IN_HEADING })).toBeVisible();
    await expect(phone.page.getByText("Passkey not recognised")).toBeVisible();
    await page.goto("/settings/users");
    await expect(page.getByRole("list", { name: "Your passkeys" }).getByRole("listitem")).toHaveCount(1);
  } finally {
    await phone.context.close();
  }
});

test("a computer signs in another by its short code, just this once, and signs it out in Settings", { tag: ["@settings", "@login"] }, async ({ page, browser }) => {
  test.slow();
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.5" });
  const authenticator = await addSavedPasskey(page);
  const computer = await newDevice(browser, { address: "198.51.100.7", viewport: { width: 1440, height: 900 } });
  try {
    await page.goto("/settings/users");
    await page.getByRole("button", { name: "Sign in another device" }).click();
    await page.getByLabel("Code on the other device").fill(computer.request.shortCode.toLowerCase());
    await page.getByRole("button", { name: "Continue" }).click();
    // Somewhere else: the stronger warning
    await expect(page.getByText("A different internet connection from this device")).toBeVisible();
    await expect(page.getByText("Did someone send you this, or ask you to do it?")).toBeVisible();
    await page.getByRole("button", { name: "Just this once" }).click();
    await typeCode(computer.page, await shownCode(page));
    await savePasskey(authenticator);

    // Straight to the budget, with no offer of a passkey, which it can't make
    await expect(computer.page.getByRole("heading", { name: "December 2022" })).toBeVisible();
    await computer.page.goto("/settings/users");
    await expect(computer.page.getByText("You're signed in here just this once")).toBeVisible();
    for (const path of ["passkeys/options", "users/invites", "user/delete/options", "oauth/interaction/x/confirm"]) {
      const refused = await computer.context.request.post(`http://localhost:${BACKEND_PORT}/api/${path}`, { data: {} });
      expect(refused.status(), path).toBe(403);
    }
    const cookie = (await computer.context.cookies()).find(({ name }) => name === "connect.sid");
    expect(cookie.expires - Date.now() / 1000).toBeLessThanOrEqual(12 * 60 * 60 + 1);

    await expect(page.getByRole("heading", { name: "The other device is signed in" })).toBeVisible();
    await page.goto("/settings/users");
    const devices = page.getByRole("list", { name: "Other devices" });
    await expect(devices.getByRole("listitem")).toContainText("just this once, until");
    await devices.getByRole("button", { name: /^Sign out/ }).click();
    await expect(devices).toHaveCount(0);
    await computer.page.reload();
    await expect(computer.page.getByRole("heading", { name: SIGN_IN_HEADING })).toBeVisible();
  } finally {
    await computer.context.close();
  }
});

// An MCP client's side of OAuth (the SDK's OAuthClientProvider), kept in
// memory, with a local server as its redirect URI. Used by the MCP tests below.
const mcpOAuthClient = async (clientName) => {
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/client");
  const baseUrl = `http://localhost:${FRONTEND_PORT}`;
  const callbackServer = http.createServer((_req, res) => res.end("connected"));
  await new Promise((resolve) => callbackServer.listen(0, resolve));
  const redirectUrl = `http://localhost:${callbackServer.address().port}/callback`;
  const store = {};
  const authProvider = {
    redirectUrl,
    clientMetadata: {
      client_name: clientName,
      redirect_uris: [redirectUrl],
      // What a connect asks for since the 401 names no scope (see docs/features/assistant/plan.md)
      scope: "budget:read budget:write",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    clientInformation: (context) => (context ? store.info?.[context.issuer] : undefined),
    saveClientInformation: (info, context) => context && ((store.info ??= {})[context.issuer] = info),
    tokens: () => store.tokens,
    saveTokens: (tokens) => (store.tokens = tokens),
    state: () => (store.state = crypto.randomUUID()),
    saveDiscoveryState: (state) => (store.discovery = state),
    discoveryState: () => store.discovery,
    redirectToAuthorization: (url) => (store.authUrl = url),
    saveCodeVerifier: (verifier) => (store.verifier = verifier),
    codeVerifier: () => store.verifier,
  };
  const newTransport = () => new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`), { authProvider });
  return { baseUrl, store, callbackServer, redirectUrl, newTransport, clientId: () => store.info[`${baseUrl}/oauth`].client_id };
};

// Moves the end of the OAuth provider's sign-ins, which last 7 days: -7 ends
// them, as if a week had passed, and 7 puts them back
const moveSignInEnd = (days) =>
  execFileSync("docker", [
    "exec", MYSQL_CONTAINER, "mariadb", "-uroot", `-p${MYSQL_PASSWORD}`, MYSQL_DATABASE,
    "-e", `UPDATE oauthStore SET expiresAt = expiresAt + ${days * 24 * 3600} WHERE model = 'Session'`,
  ]);

test("an MCP client connects through the consent page and is revoked in Settings", { tag: "@mcp" }, async ({ page, request }) => {
  const { Client, UnauthorizedError } = await import("@modelcontextprotocol/client");
  const { baseUrl, store, callbackServer, redirectUrl, newTransport, clientId } = await mcpOAuthClient("Test MCP client");

  // No token yet: the client is told to authorize and gets its authorize URL
  const transport = newTransport();
  await expect(new Client({ name: "e2e", version: "1" }).connect(transport)).rejects.toBeInstanceOf(UnauthorizedError);

  // The user approves on the consent page (the page is signed in)
  await page.goto(store.authUrl.href);
  await expect(page.getByText("Test MCP client wants to read and change your budget")).toBeVisible();
  await page.getByRole("button", { name: "Allow" }).click();
  await page.waitForURL(`${redirectUrl}?**`);
  const returned = new URL(page.url()).searchParams;
  expect(returned.get("state")).toBe(store.state);
  await transport.finishAuth(returned);
  expect(store.tokens.refresh_token).toBeTruthy();

  // The token works: the registry's tools are listed and one runs
  const client = new Client({ name: "e2e", version: "1" });
  await client.connect(newTransport());
  const { tools } = await client.listTools();
  const find = tools.find((tool) => tool.name === "find_transactions");
  expect(find?.annotations?.readOnlyHint).toBe(true);
  const result = await client.callTool({ name: "find_transactions", arguments: { limit: 2 } });
  expect(result.isError).toBeFalsy();
  expect(JSON.parse(result.content[0].text)).toBeTruthy();
  await client.close();

  // It can change the budget, so its access ends with the 7-day sign-in
  const refreshTokens = () =>
    request.post(`${baseUrl}/oauth/token`, {
      form: { grant_type: "refresh_token", client_id: clientId(), refresh_token: store.tokens.refresh_token },
    });
  moveSignInEnd(-7);
  expect((await refreshTokens()).status()).toBe(400);
  moveSignInEnd(7);
  const refreshed = await refreshTokens();
  expect(refreshed.status()).toBe(200);
  store.tokens = await refreshed.json();

  // Connected apps lists it; Revoke removes it
  await page.goto("/settings/connected-apps");
  // Closed only once the page has left it: a browser may still ask it for
  // /favicon.ico, and a refused request is a console error
  callbackServer.close();
  await expect(page.getByText("Test MCP client")).toBeVisible();
  await expect(page.getByText("Reads and changes the budget.")).toBeVisible();
  const revoked = page.waitForResponse((response) => response.request().method() === "DELETE" && response.ok());
  await page.getByRole("button", { name: "Revoke Test MCP client" }).click();
  await revoked;
  await expect(page.getByText("No apps are connected.")).toBeVisible();

  // Its refresh token no longer gets a new access token
  const refresh = await refreshTokens();
  expect(refresh.status()).toBe(400);
  expect((await refresh.json()).error).toBe("invalid_grant");
});

// Read only on the consent page: the grant refuses budget:write, so every token
// from it (refresh tokens too) can read, and refresh prices, but not change
const jwtScopes = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url")).scope.split(" ");

test("an MCP client allowed read only can't change the budget", { tag: "@mcp" }, async ({ page, request }) => {
  const { Client, UnauthorizedError } = await import("@modelcontextprotocol/client");
  const { baseUrl, store, callbackServer, redirectUrl, newTransport, clientId } = await mcpOAuthClient("Brief MCP client");
  const transport = newTransport();
  await expect(new Client({ name: "e2e", version: "1" }).connect(transport)).rejects.toBeInstanceOf(UnauthorizedError);

  // The switch is off by default; on, the page says what the app can't do
  await page.goto(store.authUrl.href);
  await expect(page.getByText("Brief MCP client wants to read and change your budget")).toBeVisible();
  const readOnly = page.getByLabel("Read only: this app can't change your budget");
  await expect(readOnly).not.toBeChecked();
  await readOnly.check();
  await expect(page.getByText("Brief MCP client wants to read your budget")).toBeVisible();
  await expect(page.getByText(/It can still fetch the newest market prices/)).toBeVisible();
  await page.getByRole("button", { name: "Allow" }).click();
  await page.waitForURL(`${redirectUrl}?**`);
  const callbackParams = new URL(page.url()).searchParams;
  // Closed only once the page has left it: a browser may still ask it for
  // /favicon.ico, and a refused request is a console error
  await page.goto("/settings/connected-apps");
  callbackServer.close();
  await transport.finishAuth(callbackParams);

  // Its token carries budget:read, not budget:write
  expect(jwtScopes(store.tokens.access_token)).toContain("budget:read");
  expect(jwtScopes(store.tokens.access_token)).not.toContain("budget:write");

  // Reads work, and so does refreshing the prices (the mock's closes, which an
  // earlier forced refresh already saved)
  const client = new Client({ name: "e2e", version: "1" });
  await client.connect(newTransport());
  const read = await client.callTool({ name: "find_transactions", arguments: { limit: 1 } });
  expect(read.isError).toBeFalsy();
  const prices = await client.callTool({ name: "refresh_portfolio_prices", arguments: { summary: "Refresh prices" } });
  expect(prices.isError).toBeFalsy();
  expect(JSON.parse(prices.content[0].text)).toEqual({ failed: [] });
  await client.close();

  // A change answers 403 insufficient_scope, before the tool runs
  const change = await request.post(`${baseUrl}/mcp`, {
    headers: {
      Authorization: `Bearer ${store.tokens.access_token}`,
      Accept: "application/json, text/event-stream",
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "create_vendor", arguments: { summary: "Add a vendor", vendorName: "Read Only Vendor" } },
    },
  });
  expect(change.status()).toBe(403);
  expect(change.headers()["www-authenticate"]).toContain('error="insufficient_scope"');
  expect((await getJson(page, "vendor")).some((vendor) => vendor.vendorName === "Read Only Vendor")).toBe(false);

  // A refresh stays read only, even one that asks for budget:write: the
  // provider gives a refreshed token only what the grant allows
  const refresh = (refreshToken, scope) =>
    request.post(`${baseUrl}/oauth/token`, {
      form: { grant_type: "refresh_token", client_id: clientId(), refresh_token: refreshToken, ...(scope && { scope }) },
    });
  const refreshed = await refresh(store.tokens.refresh_token);
  expect(refreshed.status()).toBe(200);
  const tokens = await refreshed.json();
  expect(jwtScopes(tokens.access_token)).toEqual(["budget:read"]);
  const escalated = await refresh(tokens.refresh_token, "budget:read budget:write");
  expect(escalated.status()).toBe(200);
  const escalatedTokens = await escalated.json();
  expect(escalatedTokens.scope).toBe("budget:read");
  expect(jwtScopes(escalatedTokens.access_token)).toEqual(["budget:read"]);

  // It stays connected when the 7-day sign-in ends, still read only, until it
  // is revoked below
  moveSignInEnd(-7);
  const weekLater = await refresh(escalatedTokens.refresh_token);
  expect(weekLater.status()).toBe(200);
  const laterTokens = await weekLater.json();
  expect(jwtScopes(laterTokens.access_token)).toEqual(["budget:read"]);
  moveSignInEnd(7);

  // Connected apps says so; revoke it
  await page.goto("/settings/connected-apps");
  await expect(page.getByText("Reads the budget (read only).")).toBeVisible();
  const revoked = page.waitForResponse((response) => response.request().method() === "DELETE" && response.ok());
  await page.getByRole("button", { name: "Revoke Brief MCP client" }).click();
  await revoked;
  await expect(page.getByText("No apps are connected.")).toBeVisible();
  expect((await refresh(laterTokens.refresh_token)).status()).toBe(400);
});

// The assistant's changes are steps of the global undo history, like the
// user's own: the top bar's Undo and Redo (and the open Vendors grid) follow.
// Its getting-started tour (Components/GettingStarted/tours.js `assistant`):
// a real request in the user's own budget
test.describe("the assistant's tour", { tag: ["@assistant", "@getting-started"] }, () => {
  test.use({ reducedMotion: "reduce" });
  const REQUEST = /^Move \$5 from (.+) to (.+)$/;
  const stop = (page, title) => page.getByRole("dialog", { name: title, exact: true });
  const chat = (page) => page.locator('[data-tour="assistant-chat"]');
  const composer = (page) => chat(page).getByRole("textbox");
  const transfers = async (page) => (await getJson(page, "envelope-transfer")).length;
  // The budget is set up, and nobody has chatted with the assistant yet
  const startTour = async (page) => {
    await page.route("**/api/setup-progress", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ json: { ...(await response.json()), hasAskedAssistant: false, skipped: [] } });
    });
    await fakeGettingStartedUser(page);
    await page.goto("/");
    await page.getByRole("button", { name: /^Optional steps, / }).click();
    await page.getByRole("dialog", { name: /^You're set up/ }).getByRole("tab", { name: "Meet the assistant" }).click();
    await expect(stop(page, "Meet the assistant ✨")).toContainText("Your turn");
  };

  test("types a request to send, waits for Approve, and Undo takes the move back", async ({ page }) => {
    const before = await transfers(page);
    await startTour(page);
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(stop(page, "Just ask")).toBeVisible();
    await expect(composer(page)).toHaveValue(REQUEST);
    await composer(page).press("Enter");

    await expect(stop(page, "You have the last word 👍")).toContainText("Your turn");
    await expect(page.locator(".driver-active-element")).toHaveAttribute("data-tour", "assistant-approval");
    expect(await transfers(page)).toBe(before);
    await chat(page).getByRole("button", { name: "Approve" }).click();

    await expect(stop(page, "Now it's yours 🎉")).toContainText("Undo takes it back");
    await expect.poll(() => transfers(page)).toBe(before + 1);
    await stop(page, "Now it's yours 🎉").getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(() => transfers(page)).toBe(before);
  });

  test("stops at where questions go first, until that was agreed to", async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem("assistantAgreedServices"));
    await startTour(page);
    await stop(page, "Meet the assistant ✨").getByRole("button", { name: "Take me there" }).click();
    await expect(stop(page, "First, where your words go")).toContainText("Your turn");
    await expect(page.locator(".driver-active-element")).toHaveAttribute("data-tour", "assistant-notice");
    await chat(page).getByRole("button", { name: "OK, let's go" }).click();
    await expect(stop(page, "Just ask")).toBeVisible();
    await expect(composer(page)).toHaveValue(REQUEST);
  });

  test("a question instead of a change has nothing to approve, and closing the chat ends the tour", async ({ page }) => {
    await startTour(page);
    await stop(page, "Meet the assistant ✨").getByRole("button", { name: "Take me there" }).click();
    await expect(composer(page)).toHaveValue(REQUEST);
    await composer(page).fill("Which accounts do I have?");
    await composer(page).press("Enter");
    const approval = stop(page, "You have the last word 👍");
    await expect(approval).toContainText("Nothing to approve right now");
    await approval.getByRole("button", { name: "Next" }).click();
    // Paused, so the page isn't dimmed
    await stop(page, "Now it's yours 🎉").getByRole("button", { name: "Pause tour" }).click();
    await expect(page.locator('[data-tour="tour-button"]')).toHaveText("Resume tour");
    await chat(page).getByRole("button", { name: "Close assistant" }).click();
    await expect(page.locator('[data-tour="tour-button"]')).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: /^You're set up/ })).toBeVisible();
  });

  test.describe("on a phone, where the chat covers the page", () => {
    test.use({ viewport: { width: 480, height: 1120 } });

    test("the stops show over the chat, clear of what comes next; Deny changes nothing", async ({ page }) => {
      const before = await transfers(page);
      // driver.js's popover, and the button that comes next, don't overlap
      const clearOf = async (title, button) => {
        const popover = await stop(page, title).boundingBox();
        const next = await button.boundingBox();
        expect(popover.y + popover.height <= next.y || popover.y >= next.y + next.height).toBe(true);
      };
      await startTour(page);
      await stop(page, "Meet the assistant ✨").getByRole("button", { name: "Take me there" }).click();
      await expect(stop(page, "Just ask")).toBeVisible();
      await expect(composer(page)).toHaveValue(REQUEST);
      const send = chat(page).getByRole("button", { name: "Send message" });
      await clearOf("Just ask", send);
      await send.click();
      const deny = chat(page).getByRole("button", { name: "Deny" });
      await expect(stop(page, "You have the last word 👍")).toBeVisible();
      await clearOf("You have the last word 👍", deny);
      await deny.click();
      await expect(stop(page, "Now it's yours 🎉")).toBeVisible();
      expect(await transfers(page)).toBe(before);
    });
  });
});

test.describe("assistant undo", { tag: "@assistant" }, () => {
  const panel = (page) => page.getByRole("complementary", { name: "Assistant" });
  const vendorRow = (page, name) => page.getByRole("row", { name: new RegExp(name) });
  const vendorID = async (page, name) =>
    (await getJson(page, "vendor")).find((vendor) => !vendor.vendorDeleted && vendor.vendorName === name)?.vendorID;
  const askAndApprove = async (page, text) => {
    const done = panel(page).getByText("Done, the change was made.");
    await panel(page).getByRole("textbox").fill(text);
    await panel(page).getByRole("textbox").press("Enter");
    const approve = panel(page).getByRole("button", { name: "Approve" });
    await approve.waitFor();
    const before = await done.count();
    await approve.click();
    await expect(done).toHaveCount(before + 1);
  };
  const snackbar = (page, text) => expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();

  test("an added vendor is undone and redone from the top bar", async ({ page }) => {
    await page.goto("/settings/vendors");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).click();

    await askAndApprove(page, "add vendor Undo Vendor");
    await expect(vendorRow(page, "Undo Vendor")).toBeVisible();

    // The asking tab's own SSE event didn't drop the step
    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, "Undid: add vendor");
    await expect(vendorRow(page, "Undo Vendor")).toHaveCount(0);
    expect(await vendorID(page, "Undo Vendor")).toBeUndefined();

    await page.getByRole("button", { name: "Redo" }).click();
    await snackbar(page, "Redid: add vendor");
    await expect(vendorRow(page, "Undo Vendor")).toBeVisible();
    expect(await vendorID(page, "Undo Vendor")).toBeDefined();

    // Leave the data as it was
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(vendorRow(page, "Undo Vendor")).toHaveCount(0);
    expect(await vendorID(page, "Undo Vendor")).toBeUndefined();
  });

  test("a vendor the assistant deleted comes back with its ID, and goes again on redo", async ({ page }) => {
    await page.goto("/settings/vendors");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).click();

    await askAndApprove(page, "add vendor Deleted Vendor");
    const id = await vendorID(page, "Deleted Vendor");
    await askAndApprove(page, `delete vendor ${id}`);
    await expect(vendorRow(page, "Deleted Vendor")).toHaveCount(0);

    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, "Undid: delete vendor");
    await expect(vendorRow(page, "Deleted Vendor")).toBeVisible();
    expect(await vendorID(page, "Deleted Vendor")).toBe(id);

    await page.getByRole("button", { name: "Redo" }).click();
    await expect(vendorRow(page, "Deleted Vendor")).toHaveCount(0);
    expect(await vendorID(page, "Deleted Vendor")).toBeUndefined();
  });

  const undoLast = async (page, label) => {
    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, `Undid: ${label}`);
  };
  const openAssistant = async (page, path) => {
    await page.goto(path);
    await page.getByRole("button", { name: "Open assistant" }).click();
  };
  const account = async (page, id) =>
    (await getJson(page, "account/settings")).find((row) => row.accountID === id);

  test("its changes to an account are undone, with the page open or not", async ({ page }) => {
    await openAssistant(page, "/settings/accounts");
    const before = await account(page, 3);

    await askAndApprove(page, "rename account 3 to Wallet");
    await expect(page.getByRole("row", { name: /Wallet/ })).toBeVisible();
    await askAndApprove(page, "set account 3 to 75");
    expect(await account(page, 3)).toMatchObject({ accountName: "Wallet", startingBalance: 75 });
    await undoLast(page, "edit account");
    await undoLast(page, "edit account");
    await expect(page.getByRole("row", { name: /Cash/ })).toBeVisible();
    expect(await account(page, 3)).toMatchObject({
      accountName: before.accountName,
      startingBalance: before.startingBalance,
      balance: before.balance,
    });

    // Without the page's grid
    await openAssistant(page, "/transactions");
    await askAndApprove(page, "delete account 3");
    expect(await account(page, 3)).toBeUndefined();
    await undoLast(page, "delete account");
    expect(await account(page, 3)).toEqual(before);
    await askAndApprove(page, "leave account 1 out of net worth");
    expect((await account(page, 1)).accountInNetWorth).toBe(0);
    await undoLast(page, "edit net worth setting");
    expect((await account(page, 1)).accountInNetWorth).toBe(1);
  });

  test("a statement is imported once, and one undo takes it back", async ({ page }) => {
    await openAssistant(page, "/transactions");
    const count = async () => (await getJson(page, "transaction")).length;
    const before = await count();
    await askAndApprove(page, "import a statement into 1");
    await expect(panel(page).getByText("Import the statement (2 transactions, $0.00 in, $40.00 out, Dec 18 to Dec 19)")).toBeVisible();
    expect(await count()).toBe(before + 2);

    // The same lines again: refused, even when approved
    await panel(page).getByRole("textbox").fill("import a statement into 1");
    await panel(page).getByRole("textbox").press("Enter");
    await panel(page).getByRole("button", { name: "Approve" }).click();
    await expect(panel(page).getByText(/^Error: Nothing was imported: the account already has/).last()).toBeVisible();
    expect(await count()).toBe(before + 2);

    await undoLast(page, "import 2 transactions");
    expect(await count()).toBe(before);
    await page.getByRole("button", { name: "Redo" }).click();
    await snackbar(page, "Redid: import 2 transactions");
    expect(await count()).toBe(before + 2);
    await undoLast(page, "import 2 transactions");
    expect(await count()).toBe(before);

    // A pending one the bank has takes the bank's amount, until the undo
    const pending = async () =>
      (await getJson(page, "transaction")).filter((row) => row.accountID === 1 && row.transactionPending);
    const [first] = await pending();
    const now = async () =>
      (await getJson(page, "transaction")).find((row) => row.transactionID === first.transactionID);
    await askAndApprove(page, `import a statement into 1 with pending ${first.transactionID} at -3.21`);
    expect(await now()).toMatchObject({ transactionPending: 0, transactionAmt: -3.21 });
    await undoLast(page, "import 2 transactions");
    expect(await now()).toMatchObject({ transactionPending: 1, transactionAmt: first.transactionAmt });
  });

  test("a budget formula is worked out, shows in Budget Config and is undone", async ({ page }) => {
    const envelope = async () =>
      (await getJson(page, "category")).find((row) => row.categoryID === 6);
    await openAssistant(page, "/settings/budget");
    const before = await envelope();
    const formula = '=REF(COLUMN("categoryBudgetFormula"), ROW(4)) / 3';
    await askAndApprove(page, `budget envelope 6 with ${formula}`);
    const cell = page.locator('[role="row"][data-id="6"] [data-field="categoryBudgetFormula"]');
    await expect(cell).toHaveText("$26.67");
    expect(await envelope()).toMatchObject({ categoryBudget: 26.67, categoryBudgetFormula: formula });

    await undoLast(page, "edit envelope");
    expect(await envelope()).toMatchObject({
      categoryBudget: before.categoryBudget,
      categoryBudgetFormula: before.categoryBudgetFormula,
    });
  });
});

// The assistant's Portfolio tools, with the scripted model. Each test starts
// from the seed's portfolio and leaves it as it found it.
test.describe("assistant portfolio tools", { tag: ["@assistant", "@portfolio"] }, () => {
  const today = TEST_NOW.slice(0, 10);
  const panel = (page) => page.getByRole("complementary", { name: "Assistant" });
  const rowOf = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const activities = async (page) => (await getJson(page, "portfolio")).activities;
  const snackbar = (page, text) => expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();
  const openWithPanel = async (page, path) => {
    await page.goto(path);
    await page.getByRole("button", { name: "Open assistant" }).click();
    await expect(panel(page)).toBeVisible();
  };
  const ask = async (page, text) => {
    await panel(page).getByRole("textbox").fill(text);
    await panel(page).getByRole("textbox").press("Enter");
  };
  const approve = async (page) => {
    await panel(page).getByRole("button", { name: "Approve" }).click();
    await expect(panel(page).getByText("Done, the change was made.").last()).toBeVisible();
  };
  const addByAPI = async (page, fields) => {
    const response = await page.request.post("/api/portfolio/activity", {
      data: { portfolioAccountID: 2, securityID: 2, ...fields, today },
    });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()).activityID;
  };

  test("a trade waits for Approve, reaches the open grid and is undone and redone", async ({ page }) => {
    await openWithPanel(page, "/portfolio?tab=activity");
    const before = await activities(page);

    await ask(page, "buy 3 xeqt");
    await expect(panel(page).getByText("Buy 3 XEQT.TO in the TFSA", { exact: true })).toBeVisible();
    expect(await activities(page)).toHaveLength(before.length);
    await approve(page);

    const added = (await activities(page)).find((row) => !before.some((old) => old.activityID === row.activityID));
    expect(added).toMatchObject({
      portfolioAccountID: 1,
      activityType: "buy",
      activityQuantity: 3,
      activityPrice: 25,
      activityAmount: -75,
    });
    await expect(rowOf(page, added.activityID)).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, "Undid: add portfolio activity");
    await expect(rowOf(page, added.activityID)).toHaveCount(0);
    expect(await activities(page)).toHaveLength(before.length);

    await page.getByRole("button", { name: "Redo" }).click();
    await snackbar(page, "Redid: add portfolio activity");
    await expect(rowOf(page, added.activityID)).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(rowOf(page, added.activityID)).toHaveCount(0);
  });

  test("a split is a split activity, and its undo puts the shares back", async ({ page }) => {
    await openWithPanel(page, "/portfolio?tab=activity");
    const shares = async () =>
      (await getJson(page, "portfolio")).holdings.find((row) => row.symbol === "XEQT.TO" && row.portfolioAccountID === 1).shares;
    const before = await shares();

    // The seed has no split Yahoo lists
    await ask(page, "check splits");
    await expect(panel(page).getByText("Yahoo lists 0 split(s) you haven't entered.")).toBeVisible();

    await ask(page, "split xeqt 2 for 1");
    await expect(panel(page).getByText("Split XEQT.TO 2 for 1 in the TFSA", { exact: true })).toBeVisible();
    await approve(page);
    const [split] = (await activities(page)).filter((row) => row.activityType === "split");
    expect(split).toMatchObject({ securitySymbol: "XEQT.TO", activitySplitNew: 2, activitySplitOld: 1, activityAmount: null });
    await expect(rowOf(page, split.activityID).locator('[data-field="splitRatio"]')).toHaveText("2 for 1");
    expect(await shares()).toBe(before * 2);

    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, "Undid: add portfolio activity");
    await expect(rowOf(page, split.activityID)).toHaveCount(0);
    expect(await shares()).toBe(before);
  });

  test("a denied trade changes nothing", async ({ page }) => {
    await openWithPanel(page, "/portfolio?tab=activity");
    const before = await activities(page);
    await ask(page, "buy 2 xeqt");
    await panel(page).getByRole("button", { name: "Deny" }).click();
    await expect(panel(page).getByText("Okay, I did not change anything.")).toBeVisible();
    expect(await activities(page)).toHaveLength(before.length);
  });

  test("a bulk create with its sale listed first is one undo step", async ({ page }) => {
    await openWithPanel(page, "/portfolio?tab=activity");
    const before = await activities(page);
    const added = async () =>
      (await activities(page)).filter((row) => ["Mock sale", "Mock buy"].includes(row.activityMemo));

    await ask(page, "import portfolio trades");
    await expect(panel(page).getByText("Import 2 portfolio trades", { exact: true })).toBeVisible();
    await approve(page);
    const rows = await added();
    expect(rows.map((row) => row.activityType).sort()).toEqual(["buy", "sell"]);

    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, "Undid: add 2 portfolio activities");
    await expect.poll(added).toEqual([]);

    // Redo puts both back in one request, under the same IDs
    const restored = waitForApi(page, "POST", "portfolio/activity/restore");
    await page.getByRole("button", { name: "Redo" }).click();
    await restored;
    expect((await added()).map((row) => row.activityID).sort()).toEqual(rows.map((row) => row.activityID).sort());

    await page.getByRole("button", { name: "Undo" }).click();
    await snackbar(page, "Undid: add 2 portfolio activities");
    await expect.poll(added).toEqual([]);
    expect(await activities(page)).toHaveLength(before.length);
  });

  test("a bulk delete of a buy and its later sale is undone, from the grid and from the assistant", async ({ page }) => {
    const buy = await addByAPI(page, { activityDate: "2022-12-16", activityType: "buy", activityQuantity: 5, activityPrice: 140 });
    const sale = await addByAPI(page, { activityDate: "2022-12-19", activityType: "sell", activityQuantity: 5, activityPrice: 150 });
    const ids = [buy, sale];
    const stored = async () =>
      (await activities(page)).filter((row) => ids.includes(row.activityID)).map((row) => row.activityID);

    // The grid is newest first, so the sale would come back before its buy
    await openWithPanel(page, "/portfolio?tab=activity");
    for (const id of ids) await rowOf(page, id).getByRole("checkbox", { name: "Select row" }).check();
    await page.getByRole("button", { name: "Delete selected (2)" }).click();
    const deleted = waitForApi(page, "DELETE", "portfolio/activity");
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await deleted;
    await expect(rowOf(page, sale)).toHaveCount(0);

    await undoRedo(page, "Undo", "POST", "portfolio/activity/restore");
    await snackbar(page, "Undid: delete 2 portfolio activities");
    await expect(rowOf(page, buy)).toHaveCount(1);
    await expect(rowOf(page, sale)).toHaveCount(1);
    expect((await stored()).sort()).toEqual([...ids].sort());

    // The same through the assistant's delete
    await ask(page, `delete activities ${buy} and ${sale}`);
    await expect(panel(page).getByText(`Delete activities ${buy} and ${sale}`, { exact: true })).toBeVisible();
    await approve(page);
    await expect.poll(stored).toEqual([]);
    await expect(rowOf(page, sale)).toHaveCount(0);

    await undoRedo(page, "Undo", "POST", "portfolio/activity/restore");
    await expect(rowOf(page, buy)).toHaveCount(1);
    expect((await stored()).sort()).toEqual([...ids].sort());

    const removed = await page.request.delete("/api/portfolio/activity", { data: { ids, today } });
    expect(removed.ok()).toBe(true);
  });

  test("the Activity tab is opened and filtered, and stays on the account shown", async ({ page }) => {
    await openWithPanel(page, "/portfolio?account=2");
    await ask(page, "show portfolio buys");
    await expect(panel(page).getByText("Here it is.")).toBeVisible();
    await expect(page).toHaveURL(/tab=activity/);
    await expect(page).toHaveURL(/account=2/);
    await expect(page.getByRole("tab", { name: /^Activity/ })).toHaveAttribute("aria-selected", "true");
    // The RRSP's buy; not its deposit, and not the TFSA's buys
    await expect(rowOf(page, 5)).toBeVisible();
    await expect(rowOf(page, 4)).toHaveCount(0);
    await expect(rowOf(page, 2)).toHaveCount(0);
  });

  test("a Net Worth link is previewed, approved and replaces the listed entry", async ({ page }) => {
    const call = async (method, path, data) => {
      const response = await page.request.fetch(`/api/${path}`, { method, data });
      expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
      return response.json();
    };
    const { insertId: itemID } = await call("POST", "networth/category", {
      netWorthCatName: "Assistant link",
      netWorthCatType: "asset",
    });
    const { insertId: manualID } = await call("POST", "networth", {
      netWorthCatID: itemID,
      netWorthDate: "2022-10-31",
      netWorthAmt: 1,
    });
    const linkedItem = async () =>
      (await getJson(page, "portfolio/accounts")).find((account) => account.portfolioAccountID === 2).netWorthCatID;
    const itemEntries = async () => (await getJson(page, "networth")).filter((entry) => entry.netWorthCatID === itemID);

    await openWithPanel(page, "/portfolio");
    await ask(page, `link account 2 to net worth item ${itemID}`);
    await expect(panel(page).getByText("Link to Net Worth, replacing 1 entries", { exact: true })).toBeVisible();
    expect(await linkedItem()).toBeNull();
    expect((await itemEntries()).map((entry) => entry.netWorthID)).toEqual([manualID]);

    await approve(page);
    expect(await linkedItem()).toBe(itemID);
    const generated = await itemEntries();
    expect(generated.length).toBeGreaterThan(0);
    expect(generated.map((entry) => entry.netWorthID)).not.toContain(manualID);
    expect(generated.every((entry) => entry.portfolioAccountID === 2)).toBe(true);

    await call("DELETE", "portfolio/accounts/2/net-worth");
    for (const { netWorthID } of generated) await call("DELETE", "networth", { id: netWorthID });
    await call("DELETE", "networth/category", { id: itemID });
  });
});

// Providers and models chosen in Settings, the model picker in the panel and
// the token counts (the mock model answers for every provider while
// ASSISTANT_PROVIDER=mock; each reply reports 5 tokens in and 5 out).
test("a provider added in Settings gives the panel a model picker with token counts", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const picker = panel.getByRole("combobox", { name: "Model" });
  const ask = async (text) => {
    await panel.getByRole("textbox").fill(text);
    await panel.getByRole("textbox").press("Enter");
  };

  // The server's own model is listed, read-only
  await page.goto("/settings/assistant");
  await expect(page.getByRole("heading", { name: "Assistant" })).toBeVisible();
  await expect(page.getByText("From server settings")).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit From server settings" })).toHaveCount(0);

  // Add a provider with a key and two models: a known one gets its prices
  await page.getByRole("button", { name: "Add provider" }).click();
  const dialog = page.getByRole("dialog", { name: "Add provider" });
  await dialog.getByRole("textbox", { name: /^Name/ }).fill("Test Cloud");
  await dialog.getByLabel("Kind").click();
  await page.getByRole("option", { name: "OpenAI-compatible" }).click();
  await dialog.getByLabel("Base URL").fill("http://localhost:1/v1");
  await dialog.getByLabel("API key").fill("sk-test-1234");
  const first = dialog.getByRole("group", { name: "Model 1" });
  await first.getByLabel("Model name").fill("claude-haiku-5-5");
  await first.getByLabel("Reasoning effort").click();
  await page.getByRole("option", { name: "Low" }).click();
  await expect(first.getByLabel("Input $/M")).toHaveValue("0.1");
  await expect(first.getByLabel("Output $/M")).toHaveValue("0.5");
  await expect(first.getByLabel("Cached $/M")).toHaveValue("");
  await first.getByLabel("Label", { exact: true }).fill("Haiku test");
  await dialog.getByRole("button", { name: "Add model" }).click();
  const second = dialog.getByRole("group", { name: "Model 2" });
  await second.getByLabel("Model name").fill("plain-model");
  await second.getByLabel("Label", { exact: true }).fill("Plain test");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Key •••• 1234")).toBeVisible();
  await expect(page.getByText("Haiku test")).toBeVisible();

  // The key never comes back
  const { providers } = await getJson(page, "assistant/providers");
  expect(JSON.stringify(providers)).not.toContain("sk-test-1234");
  const savedProvider = providers.find((provider) => provider.providerName === "Test Cloud");
  expect(savedProvider).toMatchObject({ hasKey: true, providerKeyLast4: "1234" });
  expect(savedProvider.models[0].modelReasoningEffort).toBe("low");
  expect(savedProvider.models[1].modelReasoningEffort).toBeNull();

  // The panel offers the models, grouped by provider
  await page.getByRole("button", { name: "Open assistant" }).click();
  await expect(picker).toBeVisible();
  await picker.click();
  await expect(page.getByRole("listbox").getByText("Test Cloud")).toBeVisible();
  await page.getByRole("option", { name: "Haiku test" }).click();
  // Another address than the server's own model: it says so first
  await expect(panel).toContainText("it goes to localhost, the AI service");
  await panel.getByRole("button", { name: "OK, let's go" }).click();
  const haikuID = (await getJson(page, "assistant")).models.find((model) => model.label === "Haiku test").id;

  // The request names the model; the reply shows its tokens, the header the total and estimate
  const chat = page.waitForRequest((request) => request.url().endsWith("/api/assistant/chat"));
  await ask("hello");
  expect((await chat).postDataJSON().modelID).toBe(haikuID);
  // Under the reply and in the header
  await expect(panel.getByText("5 in · 5 out")).toHaveCount(2);
  await expect(panel.getByLabel("Conversation usage")).toHaveText("5 in · 5 out · < $0.01");

  // Another model mid-conversation: its replies have no price, so the total is tokens only
  await picker.click();
  await page.getByRole("option", { name: "Plain test" }).click();
  await ask("hello again");
  await expect(panel.getByLabel("Conversation usage")).toHaveText("10 in · 10 out");

  // The choice is remembered by this browser
  await page.reload();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await expect(picker).toContainText("Plain test");

  // Deleting the provider leaves one model, so the picker goes away
  await page.goto("/settings/assistant");
  await page.getByRole("button", { name: "Delete Test Cloud" }).click();
  await page.getByRole("dialog", { name: "Delete provider" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Test Cloud")).toHaveCount(0);
  await page.getByRole("button", { name: "Open assistant" }).click();
  await expect(panel).toBeVisible();
  await expect(picker).toHaveCount(0);
});

// Saved conversations: the chat is kept on the server, the open one's ID in
// the browser. A reload reopens it; the header's list reopens, renames and
// deletes others. Opening a saved conversation must not push its old changes
// onto the undo history again.
test("a conversation survives a reload and can be reopened, renamed and deleted", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const done = panel.getByText("Done, the change was made.");
  const list = page.getByRole("list", { name: "Saved conversations" });
  const openList = () => panel.getByRole("button", { name: "Conversations" }).click();
  const saved = async () => (await getJson(page, "assistant/conversations")).find((one) => one.title === "add vendor Saved Vendor");

  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("textbox").fill("add vendor Saved Vendor");
  await panel.getByRole("textbox").press("Enter");
  await panel.getByRole("button", { name: "Approve" }).click();
  await expect(done).toBeVisible();
  // Undo the vendor, so the data is as it was (the conversation keeps the change)
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  // Saved once the reply, with its change, has finished
  await expect
    .poll(async () => {
      const found = await saved();
      return found ? JSON.stringify(await getJson(page, `assistant/conversations/${found.id}`)) : "";
    })
    .toContain("Done, the change was made.");

  // A reload: the conversation is back, and its old change is not an undo step
  await page.reload();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await expect(panel.getByText("add vendor Saved Vendor")).toBeVisible();
  await expect(done).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();
  await expect(panel.getByLabel("Conversation usage")).toBeVisible();

  // New chat is empty; the list reopens the old one
  await panel.getByRole("button", { name: "New chat" }).click();
  await expect(done).toHaveCount(0);
  await openList();
  await list.getByRole("button", { name: /^add vendor Saved Vendor \w{3}, / }).first().click();
  await expect(done).toBeVisible();
  await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

  // Rename it; the new title is on the server
  await openList();
  await page.getByRole("button", { name: "Rename add vendor Saved Vendor" }).click();
  const rename = page.getByRole("dialog", { name: "Rename conversation" });
  await rename.getByRole("textbox", { name: "Title" }).fill("Saved chat");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(rename).toBeHidden();
  await expect(list.getByRole("button", { name: /^Saved chat \w{3}, / })).toBeVisible();
  expect(await saved()).toBeUndefined();

  // Delete it: it leaves the list, and the open conversation becomes a new chat
  await page.getByRole("button", { name: "Delete Saved chat" }).click();
  await expect(list.getByRole("button", { name: /^Saved chat \w{3}, / })).toHaveCount(0);
  await expect(done).toHaveCount(0);
  expect((await getJson(page, "assistant/conversations")).some((one) => one.title === "Saved chat")).toBe(false);
});

// The assistant's memory: a note it writes needs no Approve, shows as a
// "Remembered" card, and is listed in Settings > Assistant > Memory, where it
// can be edited and deleted; the switch there turns memory off.
test("the assistant remembers a note without asking, and Settings lists, edits and deletes it", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const memory = page.getByRole("region", { name: "Memory" });
  const notes = async () => (await getJson(page, "assistant/memory")).notes;

  await page.goto("/settings/assistant");
  await expect(memory.getByText("No notes yet.")).toBeVisible();

  // The empty chat suggests starters; a click fills the composer
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "Monthly check-in" }).click();
  await expect(panel.getByRole("textbox")).toHaveValue(/^Do my monthly check-in/);
  await panel.getByRole("textbox").fill("remember keep answers short");
  await panel.getByRole("textbox").press("Enter");

  // A collapsed card titled with the note, and no Approve step
  await expect(panel.getByText("Remembered: keep answers short")).toBeVisible();
  await expect(panel.getByText("Done, the change was made.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(panel.getByText("memoryKind")).toBeHidden();
  const [note] = await notes();
  expect(note).toMatchObject({
    memoryKind: "preference",
    memoryText: "keep answers short",
    memoryShared: false,
    mine: true,
    addedBy: TEST_USER_EMAIL,
  });
  expect(note.memoryConversationID).toEqual(expect.any(String));

  // Settings lists it as personal; edit its text and kind
  await page.goto("/settings/assistant");
  await expect(memory.getByText("keep answers short")).toBeVisible();
  await expect(
    memory.getByRole("listitem").filter({ hasText: "keep answers short" }).getByText("Personal", { exact: true }),
  ).toBeVisible();
  await memory.getByRole("button", { name: "Edit note: keep answers short" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit note" });
  await dialog.getByLabel("Kind").click();
  await page.getByRole("option", { name: "fact" }).click();
  await dialog.getByRole("textbox", { name: "Note" }).fill("pays the card in full");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(memory.getByText("pays the card in full")).toBeVisible();
  expect((await notes())[0]).toMatchObject({ memoryKind: "fact", memoryText: "pays the card in full" });

  // The switch hides the notes (they are kept) and is saved on the server
  await memory.getByRole("switch", { name: "Remember things about how I budget" }).click();
  await expect(memory.getByText("pays the card in full")).toHaveCount(0);
  await expect.poll(async () => (await getJson(page, "assistant/memory")).enabled).toBe(false);
  expect(await notes()).toHaveLength(1);
  await memory.getByRole("switch", { name: "Remember things about how I budget" }).click();
  await expect(memory.getByText("pays the card in full")).toBeVisible();

  // Delete it
  await memory.getByRole("button", { name: "Delete note: pays the card in full" }).click();
  await expect(memory.getByText("No notes yet.")).toBeVisible();
  expect(await notes()).toEqual([]);
});

// Household memory (docs/features/assistant/household-memory.md): a household note reaches
// every member's Settings and chat, a personal one only its author's. Making
// another member's household note personal makes it yours (the author no
// longer sees it), and removing a member deletes their personal notes and
// keeps their household ones as "added by a removed user". The mock answers
// "which notes" with who it is talking with and the notes in its prompt.
test("household notes reach every member, personal ones only their author", { tag: "@assistant" }, async ({ page, browser }) => {
  test.slow();
  const ALEX = "alex@example.com";
  const GROCERIES = "groceries covers household supplies";
  const INSURANCE = "the car insurance is due in March";
  const memoryOf = (somePage) => somePage.getByRole("region", { name: "Memory" });
  const noteItem = (somePage, text) => memoryOf(somePage).getByRole("listitem").filter({ hasText: text });
  const say = async (somePage, text, replies) => {
    const panel = somePage.getByRole("complementary", { name: "Assistant" });
    await panel.getByRole("textbox").fill(text);
    await panel.getByRole("textbox").press("Enter");
    await expect(panel.getByText(replies.text)).toHaveCount(replies.count);
    return panel;
  };
  const done = (count) => ({ text: "Done, the change was made.", count });

  // The test user keeps a household note and a personal one
  await page.goto("/settings/assistant");
  await page.getByRole("button", { name: "Open assistant" }).click();
  const panel = await say(page, `remember for the household ${GROCERIES}`, done(1));
  await expect(panel.getByText(`Remembered: ${GROCERIES} (household)`)).toBeVisible();
  await say(page, "remember keep answers short", done(2));
  await expect(panel.getByText("Remembered: keep answers short", { exact: true })).toBeVisible();

  // Alex joins by an invite link
  await page.goto("/settings/users");
  const inviteUrl = await makeLink(page, () => page.getByRole("button", { name: "Invite someone" }).click(), {
    email: ALEX,
  });
  const alex = await newPerson(browser);
  try {
    await alex.page.goto(inviteUrl);
    await alex.page.getByRole("button", { name: "Create passkey" }).click();
    await expect(alex.page.getByRole("heading", { name: "December 2022" })).toBeVisible();

    // Alex's Settings has the household note, added by the test user, and not the personal one
    await alex.page.goto("/settings/assistant");
    await expect(noteItem(alex.page, GROCERIES).getByText("Household", { exact: true })).toBeVisible();
    await expect(noteItem(alex.page, GROCERIES)).toContainText(`fact · Added by ${TEST_USER_EMAIL}`);
    await expect(memoryOf(alex.page).getByText("keep answers short")).toHaveCount(0);
    const [shared] = (await getJson(alex.page, "assistant/memory")).notes;
    // The test user's conversation stays private
    expect(shared).toMatchObject({ memoryText: GROCERIES, memoryShared: true, mine: false, memoryConversationID: null });

    // Alex's chat gets the household note in its prompt, and names Alex
    // Alex hasn't agreed to the AI service in this browser yet, so the notice comes first
    await alex.page.getByRole("button", { name: "Open assistant" }).click();
    await alex.page.getByRole("button", { name: "OK, let's go" }).click();
    const alexPanel = await say(alex.page, "which notes", { text: `Talking with ${ALEX}.`, count: 1 });
    await expect(alexPanel).toContainText(`[${shared.memoryID}] fact: ${GROCERIES} (added by ${TEST_USER_EMAIL})`);
    await expect(alexPanel).not.toContainText("keep answers short");

    // Alex keeps a household note of their own; the test user sees who added it
    await say(alex.page, `remember for the household ${INSURANCE}`, done(1));
    await page.goto("/settings/assistant");
    await expect(noteItem(page, INSURANCE)).toContainText(`fact · Added by ${ALEX}`);
    await expect(noteItem(page, GROCERIES)).toContainText("fact · Added by you");
    // For a person to look at; not compared
    await page.screenshot({ path: test.info().outputPath("memory-settings.png"), fullPage: true });

    // Alex makes the test user's household note personal: it becomes Alex's
    await alex.page.goto("/settings/assistant");
    await memoryOf(alex.page).getByRole("button", { name: `Edit note: ${GROCERIES}` }).click();
    const dialog = alex.page.getByRole("dialog", { name: "Edit note" });
    await dialog.getByRole("switch", { name: "Share with the household" }).click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(noteItem(alex.page, GROCERIES).getByText("Personal", { exact: true })).toBeVisible();
    expect((await getJson(alex.page, "assistant/memory")).notes.find((one) => one.memoryText === GROCERIES)).toMatchObject({
      memoryShared: false,
      mine: true,
      addedBy: ALEX,
    });
    // The test user no longer sees it or can change it
    await page.reload();
    await expect(noteItem(page, INSURANCE)).toBeVisible();
    await expect(memoryOf(page).getByText(GROCERIES)).toHaveCount(0);
    const refused = await page.request.patch(`/api/assistant/memory/${shared.memoryID}`, { data: { memoryText: "x" } });
    expect(refused.status()).toBe(404);

    // Removing Alex deletes Alex's personal note and keeps the household one
    await page.goto("/settings/users");
    await page.getByRole("button", { name: `Remove ${ALEX}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: ALEX })).toHaveCount(0);
  } finally {
    await alex.context.close();
  }
  await page.goto("/settings/assistant");
  await expect(noteItem(page, INSURANCE)).toContainText("fact · Added by a removed user");
  const left = (await getJson(page, "assistant/memory")).notes;
  expect(left.map((one) => one.memoryText).sort()).toEqual(["keep answers short", INSURANCE]);
  expect(left.find((one) => one.memoryText === INSURANCE)).toMatchObject({ addedBy: null, mine: false });

  // Remove what this test added
  for (const text of ["keep answers short", INSURANCE])
    await memoryOf(page).getByRole("button", { name: `Delete note: ${text}` }).click();
  await expect(memoryOf(page).getByText("No notes yet.")).toBeVisible();
});

// Browser tools: the model's call runs in the panel (open a page, set the
// page's grid view, draw a chart) and the conversation continues by itself.
// The mock answers "show transactions over 100" with open_page and
// set_grid_view (an amount filter) and "chart" with show_chart.
test("the assistant opens a page and sets its table's filter", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("textbox").fill("show transactions over 100");
  await panel.getByRole("textbox").press("Enter");

  // No approval card: the page changes and the answer follows the tool results
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(panel.getByText("Here it is.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Approve" })).toHaveCount(0);
  // Amounts over 100 only: paycheques stay, the rent (negative) rows go
  await expect(page.getByRole("gridcell", { name: "Paycheque" }).first()).toBeVisible();
  await expect(page.getByRole("gridcell", { name: "September rent" })).toHaveCount(0);
});

// start_tour: the tour runs on the page, the panel stays (beside the page) or,
// on a phone, closes. Tours run without animation (see pages.spec.js).
test("the assistant starts a tour, which Escape ends", { tag: "@assistant" }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("textbox").fill("show me how to add an account");
  await panel.getByRole("textbox").press("Enter");

  await expect(page.getByRole("dialog", { name: "Settings", exact: true })).toBeVisible();
  await expect(page.locator(".driver-active-element")).toHaveAttribute("data-tour", "menu-settings");
  await expect(panel.getByText("Here it is.")).toBeVisible();
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".driver-popover")).toHaveCount(0);
});

test("the Set up my budget suggestion makes the assistant read the setup guide", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  // The test budget has envelopes, so there is nothing to set up
  await expect(panel.getByRole("button", { name: "Monthly check-in" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Set up my budget" })).toHaveCount(0);

  // An empty budget (as GET /api/assistant reports it) offers it first; the
  // panel asks again each time it opens
  await page.route("**/api/assistant", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), budgetEmpty: true } });
  });
  await panel.getByRole("button", { name: "Close assistant" }).click();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "Set up my budget" }).click();
  await expect(panel.getByRole("textbox")).toHaveValue("Help me set up my budget from my bank statements.");
  await panel.getByRole("textbox").press("Enter");

  // A read tool: no Approve step, a card with its label, then the answer
  await expect(panel.getByText("Read the setup guide")).toBeVisible();
  await expect(panel.getByText("Let's set up your budget.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

test("the assistant draws a chart in the chat", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByRole("textbox").fill("draw a chart");
  await panel.getByRole("textbox").press("Enter");

  const chart = panel.getByRole("figure", { name: "Spending by envelope" });
  await expect(chart).toBeVisible();
  await expect(chart.getByText("Spent", { exact: true })).toBeVisible();
  await expect(chart.locator("svg").first()).toBeVisible();
  await expect(panel.getByText("Here it is.")).toBeVisible();
  // The chart fits the panel instead of widening it
  const [chartBox, panelBox] = await Promise.all([chart.boundingBox(), panel.boundingBox()]);
  expect(chartBox.x + chartBox.width).toBeLessThanOrEqual(panelBox.x + panelBox.width);
});

// A chart of the Transactions table: the mock answers "chart spending by
// envelope" with open_page and set_grid_view with a column chart of spent per
// envelope. The next call without a chart clears it (a call is the whole view).
test("the assistant charts the transactions table above it", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const chart = page.getByRole("region", { name: "Chart" });
  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByRole("textbox").fill("chart spending by envelope");
  await panel.getByRole("textbox").press("Enter");

  await expect(page).toHaveURL(/\/transactions$/);
  await expect(panel.getByText("Here it is.")).toBeVisible();
  await expect(chart).toBeVisible();
  await expect(chart.getByText("Spent (sum)")).toBeVisible();
  await expect(chart.getByText("Groceries", { exact: true })).toBeVisible();
  // The rows are grouped by envelope, which the chart follows
  await expect(page.getByText(/1–\d+ of 7$/)).toBeVisible();

  await panel.getByRole("textbox").fill("show transactions over 100");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText("Here it is.")).toHaveCount(2);
  await expect(chart).toBeHidden();
  await expect(page.getByRole("gridcell", { name: "Paycheque" }).first()).toBeVisible();
});

// The page the user is on goes with every chat request (the mock's "where am
// i" answers from the line the backend adds), and read_screen gives the open
// table's view and rows (the mock's "what's on screen" says how many)
const chatBody = (request) =>
  request.url().endsWith("/api/assistant/chat") ? JSON.parse(request.postData()) : undefined;
const readScreenOutput = (request) =>
  chatBody(request)
    ?.messages.at(-1)
    .parts.find((part) => part.type === "tool-read_screen" && part.state === "output-available")?.output;

test("the assistant knows the page and reads the table on screen", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/transactions");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByRole("textbox").fill("show transactions over 100");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText("Here it is.")).toBeVisible();

  const asked = page.waitForRequest((request) => chatBody(request)?.messages.at(-1).role === "user");
  await panel.getByRole("textbox").fill("where am i");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText("You're on transactions, beside the page.")).toBeVisible();
  expect(chatBody(await asked).page).toEqual({ name: "transactions", path: "/transactions", layout: "beside" });

  const screen = page.waitForRequest(readScreenOutput);
  await panel.getByRole("textbox").fill("what's on screen");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText("Read the screen")).toBeVisible();
  await expect(panel.getByText(/^The screen shows [1-9]\d* row\(s\)\.$/)).toBeVisible();
  const output = readScreenOutput(await screen);
  expect(output.page).toEqual({ name: "transactions", path: "/transactions", layout: "beside" });
  expect(output.table).toMatchObject({
    name: "transactions",
    listView: false,
    filters: [{ column: "Amount", field: "transactionAmt", operator: ">", value: 100 }],
  });
  expect(output.table.columns).toEqual(expect.arrayContaining(["Date", "Amount", "Envelope"]));
  // The rows as the grid shows them: paycheques stay, the rent rows are filtered out
  expect(JSON.stringify(output.table.rows)).toContain("Paycheque");
  expect(JSON.stringify(output.table.rows)).not.toContain("September rent");
  expect(output.table.rows[0].Amount).toMatch(/^\$/);
});

test("the assistant reads the user guide to say how a feature works", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/envelope-transfer");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByRole("textbox").fill("how does got paid work");
  await panel.getByRole("textbox").press("Enter");

  // A read tool: a card with its label and no Approve step
  await expect(panel.getByText("Read the user guide")).toBeVisible();
  await expect(panel.getByText("The user guide explains it: Got Paid fills your envelopes.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

// Web search is the model provider's own (Assistant/webSearch.js): the mock
// streams a search the provider ran, with its sources, as Anthropic's does.
// The household switch in Settings > Assistant takes the tool away.
test("the assistant searches the web, links its sources, and can be told not to", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const ask = async (text) => {
    await panel.getByRole("textbox").fill(text);
    await panel.getByRole("textbox").press("Enter");
  };
  await page.goto("/portfolio");
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await ask("search the web for xeqt holdings");

  // A closed card naming the search (its call and result only behind a
  // click on its title), no Approve step, and the sources folded into a line
  await expect(panel.getByText("Searched the web: xeqt holdings")).toBeVisible();
  await expect(panel.getByText("Here's what I found.")).toBeVisible();
  await expect(panel.getByText("Tool called")).toBeHidden();
  await panel.getByText("Searched the web: xeqt holdings").click();
  await expect(panel.getByText("Tool called")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Approve" })).toHaveCount(0);
  const factsLink = panel.getByRole("link", { name: "XEQT fund facts" });
  await expect(factsLink).toBeHidden();
  await panel.getByText("2 sources").click();
  await expect(factsLink).toHaveAttribute("href", "https://example.com/xeqt");
  await expect(factsLink).toHaveAttribute("target", "_blank");
  await expect(panel.getByRole("link", { name: "Market news" })).toBeVisible();
  // Under the reply, and in the conversation's total in the header
  await expect(panel.getByRole("log", { name: "Message log" }).getByText("5 in · 5 out · 1 search")).toBeVisible();
  await expect(panel.getByLabel("Conversation usage")).toHaveText("5 in · 5 out · 1 search");
  // The chat goes on after a search (its call isn't sent to the model again)
  await ask("my accounts");
  await expect(panel.getByText(/The lookup returned \d+ item\(s\)\./)).toBeVisible();

  // Off for the household: the model gets no search tool and says so
  await page.goto("/settings/assistant");
  const webSearch = page.getByRole("region", { name: "Web search" });
  const toggle = webSearch.getByRole("switch", { name: "Search the web" });
  await expect(toggle).toBeChecked();
  let saved = waitForApi(page, "PATCH", "assistant/web-search");
  await toggle.click();
  await saved;
  await expect(toggle).not.toBeChecked();
  expect((await getJson(page, "assistant")).webSearch).toBe(false);
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await ask("search the web for xeqt holdings");
  await expect(panel.getByText("This model can't search the web.")).toBeVisible();
  await expect(panel.getByText(/Searched the web/)).toHaveCount(0);

  // On again, as the tests after this one expect
  saved = waitForApi(page, "PATCH", "assistant/web-search");
  await toggle.click();
  await saved;
  await expect(toggle).toBeChecked();
});

// List view (phones) has no room for a chart above the table: set_grid_view
// refuses one and tells the model to use show_chart
test.describe("the assistant on a phone", { tag: "@assistant" }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  test.use({ viewport: { width: cover.width, height: cover.height }, isMobile: true, hasTouch: true });

  test("doesn't chart the transactions table", async ({ page }) => {
    const panel = page.getByRole("dialog", { name: "Assistant" });
    await page.goto("/transactions");
    await expect(page.locator('[role="row"][data-id="31"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Chart", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Open assistant" }).tap();
    await panel.getByRole("button", { name: "New chat" }).tap();
    await panel.getByRole("textbox").fill("chart spending by envelope");
    await panel.getByRole("textbox").press("Enter");

    // The mock says so when a browser tool fails
    await expect(panel.getByText("That did not work.")).toBeVisible();
    await panel.getByRole("button", { name: "Close assistant" }).tap();
    await expect(page.getByRole("region", { name: "Chart" })).toBeHidden();
  });

  test("starts a tour and closes the chat", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/transactions");
    await expect(page.locator('[role="row"][data-id="31"]')).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).tap();
    const panel = page.getByRole("dialog", { name: "Assistant" });
    await panel.getByRole("textbox").fill("show me how to add an account");
    await panel.getByRole("textbox").press("Enter");
    await expect(panel).toBeHidden();
    await expect(page.locator(".driver-popover")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".driver-popover")).toHaveCount(0);
    await expect(panel).toBeHidden();
  });

  test("says the chat covers the page", async ({ page }) => {
    const panel = page.getByRole("dialog", { name: "Assistant" });
    await page.goto("/transactions");
    await expect(page.locator('[role="row"][data-id="31"]')).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).tap();
    await panel.getByRole("button", { name: "New chat" }).tap();
    const asked = page.waitForRequest((request) => chatBody(request)?.messages.at(-1).role === "user");
    await panel.getByRole("textbox").fill("where am i");
    await panel.getByRole("textbox").press("Enter");
    await expect(panel.getByText("You're on transactions, with the chat covering the page.")).toBeVisible();
    expect(chatBody(await asked).page).toEqual({ name: "transactions", path: "/transactions", layout: "covers" });
  });
});

// Images: an attached image is shrunk and uploaded, the message carries its
// URL, the model gets it (the mock says how many it sees), and the saved
// conversation shows it again after a reload. A pasted image is attached the
// same way. Deleting the conversation deletes the image. A 2x2 PNG keeps it fast.
test("an image attached in the chat reaches the model and comes back after a reload", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const image = panel.getByRole("img", { name: "receipt.png" });
  const loaded = () => image.evaluate((img) => img.complete && img.naturalWidth > 0);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==",
    "base64",
  );

  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByLabel("Upload file").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: png });
  await panel.getByRole("textbox").fill("what is on this receipt");
  await panel.getByRole("textbox").press("Enter");

  await expect(panel.getByText("I see 1 image(s).")).toBeVisible();
  await expect(image).toBeVisible();
  await expect.poll(loaded).toBe(true);

  // Saved with the upload's URL, not the bytes
  const saved = async () => (await getJson(page, "assistant/conversations")).find((one) => one.title === "what is on this receipt");
  let url;
  await expect
    .poll(async () => {
      const found = await saved();
      const conversation = found ? await getJson(page, `assistant/conversations/${found.id}`) : { messages: [] };
      url = conversation.messages.flatMap((message) => message.parts).find((part) => part.type === "file")?.url;
      return url ?? "";
    })
    .toMatch(/^\/api\/assistant\/attachments\/\d+$/);

  await page.reload();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await expect(image).toBeVisible();
  await expect.poll(loaded).toBe(true);

  // A pasted image (a screenshot) is attached like a picked one
  await panel.getByRole("textbox").evaluate((textarea, base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([bytes], "pasted.png", { type: "image/png" }));
    textarea.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, png.toString("base64"));
  await panel.getByRole("textbox").fill("and this one");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText("I see 1 image(s).")).toHaveCount(2);
  await expect(panel.getByRole("img", { name: "pasted.png" })).toBeVisible();

  // Deleting the conversation deletes its image
  const response = await page.request.delete(`/api/assistant/conversations/${(await saved()).id}`);
  expect(response.ok()).toBe(true);
  expect((await page.request.get(url)).status()).toBe(404);
});

// A tall screenshot is cut in the browser into overlapping slices, each
// uploaded as its own attachment: 1080x6000 makes 3 (2576px each, 200px
// overlap). The PNG is built here (white with dark bars every 100px; a few KB).
test("a tall screenshot attached in the chat is sent as slices", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const width = 1080;
  const height = 6000;
  const rows = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) {
    rows[y * (width + 1)] = 0; // filter type: none
    if (y % 100 < 10) rows.fill(0x33, y * (width + 1) + 1, (y + 1) * (width + 1));
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 0; // grayscale
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);

  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByLabel("Upload file").setInputFiles({ name: "tall.png", mimeType: "image/png", buffer: png });
  await panel.getByRole("textbox").fill("read this long screenshot");
  await panel.getByRole("textbox").press("Enter");

  await expect(panel.getByText("I see 3 image(s).")).toBeVisible();
  for (const number of [1, 2, 3]) {
    const slice = panel.getByRole("img", { name: `tall (${number} of 3).png` });
    await expect(slice).toBeVisible();
    await expect.poll(() => slice.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
  // For a person to look at; not compared
  await page.screenshot({ path: test.info().outputPath("slices.png") });

  // Delete the conversation (and its slices)
  const found = (await getJson(page, "assistant/conversations")).find((one) => one.title === "read this long screenshot");
  expect((await page.request.delete(`/api/assistant/conversations/${found.id}`)).ok()).toBe(true);
});

// CSV files: attachable with every model, uploaded as they are, shown as a
// chip with the file's name that links to the download. The mock says how many
// files it sees (a CSV reaches the model as text).
test("a CSV file attached in the chat reaches the model", { tag: "@assistant" }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  await page.goto("/settings/vendors");
  await expect(page.getByText(/of \d+$/)).toBeVisible();
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();
  await panel.getByLabel("Upload file").setInputFiles({
    name: "statement.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Date,Amount\n2022-12-01,-5.00\n"),
  });
  await panel.getByRole("textbox").fill("what is in this statement");
  await panel.getByRole("textbox").press("Enter");

  await expect(panel.getByText("I see 1 file(s).")).toBeVisible();
  const chip = panel.getByRole("link", { name: "statement.csv" });
  await expect(chip).toBeVisible();
  await expect(chip).toHaveAttribute("href", /\/api\/assistant\/attachments\/\d+$/);
  await expect(chip).toHaveAttribute("download", "statement.csv");

  const conversations = await getJson(page, "assistant/conversations");
  const found = conversations.find((one) => one.title === "what is in this statement");
  const response = await page.request.delete(`/api/assistant/conversations/${found.id}`);
  expect(response.ok()).toBe(true);
});

// The app's limits (docs/code/usage.md, "Limits"): only which one, never the file
const countedLimit = async (page, action) => {
  const request = page.waitForRequest("**/api/usage/limit");
  await action();
  return (await request).postDataJSON();
};

test("files the assistant can't take are refused, and counted by their kind only", { tag: ["@assistant", "@limits"] }, async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Assistant" });
  const upload = (files) => () =>
    panel.getByLabel("Upload file").setInputFiles(files.map((file) => ({ buffer: Buffer.from("x"), ...file })));
  await page.goto("/settings/vendors");
  await page.getByRole("button", { name: "Open assistant" }).click();
  await panel.getByRole("button", { name: "New chat" }).click();

  const pdf = { name: "Rent 2022.pdf", mimeType: "application/pdf" };
  expect(await countedLimit(page, upload([pdf]))).toEqual({ limit: "Assistant: a PDF" });
  await expect(panel.getByRole("alert")).toContainText("Attach CSV files");
  const five = Array.from({ length: 5 }, (_, i) => ({ name: `${i}.csv`, mimeType: "text/csv" }));
  expect(await countedLimit(page, upload(five))).toEqual({ limit: "Assistant: too many files" });
});

test("a file without transactions is counted as a limit", { tag: ["@transactions", "@limits"] }, async ({ page }) => {
  await page.goto("/transactions");
  const pick = () =>
    page.getByLabel("CSV file to import").setInputFiles({ name: "notes.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\nc,d") });
  expect(await countedLimit(page, pick)).toEqual({ limit: "Import: a file without transactions it can read" });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("No transactions were found");
});

// Tables and charts remember their layout in this browser's localStorage.
// Each test has its own browser context, so nothing carries over to the next.
test.describe("saved layouts", { tag: "@saved-layouts" }, () => {
  const storageKey = (id) => `savedLayout:v1:${id}`;
  const savedLayout = (page, id) =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)), storageKey(id));
  const writeLayout = (page, id, layout) =>
    page.evaluate(([key, value]) => localStorage.setItem(key, JSON.stringify(value)), [
      storageKey(id),
      layout,
    ]);
  const header = (page, field) => page.locator(`.MuiDataGrid-columnHeader[data-field="${field}"]`);
  // The columns in the order the grid shows them, without its own (`__check__`)
  const shownFields = (page) =>
    page
      .locator(".MuiDataGrid-columnHeader[data-field]")
      .evaluateAll((cells) =>
        cells.map((cell) => cell.dataset.field).filter((field) => !field.startsWith("__")),
      );

  async function openTransactionsTable(page) {
    await page.goto("/transactions");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
  }

  async function openColumnMenu(page, field) {
    await header(page, field).hover();
    await header(page, field).getByRole("button", { name: /menu/i }).click();
  }

  async function resizeColumn(page, field, by) {
    await header(page, field).hover();
    const box = await header(page, field).locator(".MuiDataGrid-columnSeparator").boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + by, y, { steps: 5 });
    await page.mouse.up();
  }

  // MUI moves a column while the pointer crosses the others, so the drag needs
  // steps (Playwright's dragTo jumps straight to the target)
  async function dragColumnBefore(page, field, targetField) {
    const from = await header(page, field).boundingBox();
    const to = await header(page, targetField).boundingBox();
    const y = from.y + from.height / 2;
    await page.mouse.move(from.x + from.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 - 10, y, { steps: 3 });
    // Past the header's padding: a drop there isn't on its draggable part,
    // and MUI puts the column back
    await page.mouse.move(to.x + 20, y, { steps: 20 });
    await page.mouse.up();
  }

  test("a resized, moved and hidden column survive a reload", async ({ page }) => {
    // Wide enough that the widened table doesn't scroll the page sideways,
    // which would put the drag's target under the sidebar
    await page.setViewportSize({ width: 1986, height: 1127 });
    await openTransactionsTable(page);
    const memoWidth = (await header(page, "transactionMemo").boundingBox()).width;

    await resizeColumn(page, "transactionMemo", 80);
    await expect
      .poll(async () => (await savedLayout(page, "transactions"))?.widths?.transactionMemo)
      .toBeGreaterThan(memoWidth + 40);

    // Memo dropped on the left half of Date goes before it
    await dragColumnBefore(page, "transactionMemo", "transactionDate");
    await expect.poll(async () => (await shownFields(page))[0]).toBe("transactionMemo");

    await openColumnMenu(page, "vendorID");
    await page.getByRole("menuitem", { name: "Hide column" }).click();
    await expect(header(page, "vendorID")).toHaveCount(0);

    const saved = await savedLayout(page, "transactions");
    expect(saved.hidden).toEqual({ vendorID: true });
    expect(saved.order[0]).toBe("transactionMemo");

    await page.reload();
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    expect((await shownFields(page))[0]).toBe("transactionMemo");
    await expect(header(page, "vendorID")).toHaveCount(0);
    const width = (await header(page, "transactionMemo").boundingBox()).width;
    expect(width).toBeGreaterThan(memoWidth + 40);
  });

  test("the table's width cap follows a widened column", async ({ page }) => {
    await openTransactionsTable(page);
    // StripedDataGrid's box around the grid holds the cap
    const cap = () =>
      page
        .locator(".MuiDataGrid-root")
        .evaluate((grid) => parseFloat(getComputedStyle(grid.parentElement).maxWidth));
    const before = await cap();
    await resizeColumn(page, "transactionMemo", 60);
    await expect.poll(cap).toBeGreaterThan(before + 40);
  });

  test("grouping's automatic hide isn't saved", async ({ page }) => {
    await openTransactionsTable(page);
    await openColumnMenu(page, "categoryID");
    await page.getByRole("menuitem", { name: "Group by Envelope" }).click();
    await expect(header(page, "categoryID")).toHaveCount(0);
    expect(await savedLayout(page, "transactions")).toBeNull();

    await page.reload();
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await expect(header(page, "categoryID")).toBeVisible();
  });

  test("the assistant's column moves aren't saved", async ({ page }) => {
    const panel = page.getByRole("complementary", { name: "Assistant" });
    await page.goto("/settings/vendors");
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await page.getByRole("button", { name: "Open assistant" }).click();
    await panel.getByRole("button", { name: "New chat" }).click();
    await panel.getByRole("textbox").fill("show transactions over 100");
    await panel.getByRole("textbox").press("Enter");
    await expect(page).toHaveURL(/\/transactions$/);
    await expect(panel.getByText("Here it is.")).toBeVisible();
    expect(await savedLayout(page, "transactions")).toBeNull();

    const conversations = await getJson(page, "assistant/conversations");
    const found = conversations.find((one) => one.title === "show transactions over 100");
    const response = await page.request.delete(`/api/assistant/conversations/${found.id}`);
    expect(response.ok()).toBe(true);
  });

  test("a new column reaches a saved table, and a removed one is dropped", async ({ page }) => {
    await openTransactionsTable(page);
    // Saved by an older version: no Memo column yet, and one that is gone
    await writeLayout(page, "transactions", {
      order: ["removedColumn", "vendorID", "transactionDate", "transactionAmt", "categoryID", "accountID"],
    });

    await page.reload();
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    const fields = await shownFields(page);
    expect(fields).not.toContain("removedColumn");
    // Memo follows Vendor by default, wherever Vendor is now
    expect(fields.slice(0, 3)).toEqual(["vendorID", "transactionMemo", "transactionPending"]);
  });

  test("the user's choice beats a column the app shows or hides itself", async ({ page }) => {
    // With one account chosen the Activity grid hides its Account column,
    // and that isn't saved as the user's
    await page.goto("/portfolio?account=2");
    await page.getByRole("tab", { name: /^Activity/ }).click();
    await expect(page.getByText(/of \d+$/)).toBeVisible();
    await expect(header(page, "portfolioAccountID")).toHaveCount(0);
    expect(await savedLayout(page, "portfolioActivity")).toBeNull();

    await writeLayout(page, "portfolioActivity", { hidden: { portfolioAccountID: false } });
    await page.reload();
    await page.getByRole("tab", { name: /^Activity/ }).click();
    await expect(header(page, "portfolioAccountID")).toBeVisible();
  });

  test("a chart switch is remembered, and a link's value wins", async ({ page }) => {
    const stack = page.getByRole("button", { name: "Stack", exact: true });
    await page.goto("/networth");
    await expect(stack).toHaveAttribute("aria-pressed", "true");
    await stack.click();
    await expect(stack).toHaveAttribute("aria-pressed", "false");
    expect(await savedLayout(page, "netWorthChart")).toEqual({ stacked: false });

    await page.goto("/networth");
    await expect(stack).toHaveAttribute("aria-pressed", "false");

    await page.goto("/networth?stack=true");
    await expect(stack).toHaveAttribute("aria-pressed", "true");
    // The link doesn't change what is saved
    expect(await savedLayout(page, "netWorthChart")).toEqual({ stacked: false });
  });

  test("Settings resets the chosen views and leaves the others", async ({ page }) => {
    await page.goto("/settings/display");
    await writeLayout(page, "transactions", { hidden: { vendorID: true } });
    await writeLayout(page, "vendors", { widths: { vendorName: 300 } });
    await page.reload();

    const transactions = page.getByRole("checkbox", { name: "Transactions table" });
    await expect(transactions).toBeEnabled();
    await expect(page.getByRole("checkbox", { name: "Vendors table" })).toBeEnabled();
    // Nothing saved for it, so nothing to reset
    await expect(page.getByRole("checkbox", { name: "Dashboard table" })).toBeDisabled();

    await transactions.check();
    await page.getByRole("button", { name: "Reset selected" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Reset", exact: true }).click();
    await expect(page.getByText("Transactions table is back to its defaults")).toBeVisible();

    expect(await savedLayout(page, "transactions")).toBeNull();
    expect(await savedLayout(page, "vendors")).toEqual({ widths: { vendorName: 300 } });
    await expect(transactions).toBeDisabled();

    await openTransactionsTable(page);
    await expect(header(page, "vendorID")).toBeVisible();
  });
});

// An envelope funds an investment account: its transactions are the account's
// deposits and withdrawals. Each test adds its own envelope, account and
// transactions and removes them again.
test.describe("funding envelope", { tag: "@portfolio" }, () => {
  const today = TEST_NOW.slice(0, 10);
  const cardOf = (page, id) => page.locator(`[role="row"][data-id="${id}"]`);
  const fundingPath = (accountID) => `portfolio/accounts/${accountID}/funding`;

  async function call(request, method, path, data) {
    const response = await request.fetch(`/api/${path}`, { method, data });
    expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
    return response.json();
  }

  async function refused(request, method, path, data, pattern) {
    const response = await request.fetch(`/api/${path}`, { method, data });
    expect(response.status(), `${method} ${path}`).toBe(400);
    expect((await response.json()).error).toMatch(pattern);
  }

  // $500 into the account and $100 back out of it, in November
  async function addFunding(request, name) {
    const { insertId: categoryID } = await call(request, "POST", "category", {
      categoryName: `${name} envelope`,
      catGroupID: 4,
      timeOpID: 2,
    });
    const { insertId: accountID } = await call(request, "POST", "portfolio/accounts", {
      portfolioAccountName: `${name} account`,
    });
    const addTransaction = async (transactionDate, transactionAmt) =>
      (
        await call(request, "POST", "transaction", {
          transactionDate,
          transactionAmt,
          categoryID,
          accountID: 1,
          transactionPending: 0,
        })
      ).insertId;
    const deposit = await addTransaction("2022-11-10", -500);
    const withdrawal = await addTransaction("2022-11-20", 100);
    return { categoryID, accountID, deposit, withdrawal };
  }

  async function removeFunding(request, { categoryID, accountID }, transactionIDs) {
    await call(request, "DELETE", fundingPath(accountID), { today });
    await call(request, "DELETE", "transaction", { ids: transactionIDs });
    await call(request, "DELETE", "category", { id: categoryID });
    await call(request, "DELETE", "portfolio/accounts", { portfolioAccountID: accountID });
  }

  const accountOn = async (request, accountID) =>
    (await call(request, "GET", `portfolio?date=${today}`)).accounts.find(
      (account) => account.portfolioAccountID === accountID,
    );

  test("an envelope's transactions are the account's cash, read-only in the Portfolio", async ({ page, request }) => {
    test.slow();
    const added = await addFunding(request, "Funding");
    const { categoryID, accountID, deposit, withdrawal } = added;

    // The dialog says what linking will do, and offers no built-in envelope
    await page.goto("/settings/accounts");
    const settingsRow = cardOf(page, `investment-${accountID}`);
    await settingsRow.getByRole("button", { name: "Funding envelope" }).click();
    let dialog = page.getByRole("dialog", { name: "Funding envelope: Funding account" });
    const envelope = dialog.getByRole("combobox", { name: "Envelope" });
    await expect(envelope.getByRole("option", { name: "Available to Budget" })).toHaveCount(0);
    await expect(envelope.getByRole("option", { name: "Account Transfer" })).toHaveCount(0);
    await envelope.selectOption({ label: "Funding envelope" });
    await expect(dialog).toContainText("2 transactions, Nov 2022: $500.00 in, $100.00 out.");
    const linked = waitForApi(page, "PUT", fundingPath(accountID));
    await dialog.getByRole("button", { name: "Confirm link" }).click();
    await linked;
    await expect(dialog).toBeHidden();
    expect(await accountOn(request, accountID)).toMatchObject({ cash: 400, value: 400 });

    // Another account can't take it, and neither side can be deleted
    await refused(request, "PUT", fundingPath(1), { categoryID, today }, /already funds Funding account/);
    await refused(request, "DELETE", "category", { id: categoryID, moveBalance: true }, /funds Funding account/);
    await refused(request, "DELETE", "portfolio/accounts", { portfolioAccountID: accountID }, /funding envelope/);

    // A Net Worth link gets November's value from the transactions
    const item = await call(request, "POST", "networth/category", {
      netWorthCatName: "Funding item",
      netWorthCatType: "asset",
    });
    const itemID = item.insertId;
    const linkPath = `portfolio/accounts/${accountID}/net-worth`;
    const { token } = await call(request, "POST", `${linkPath}/preview`, { netWorthCatID: itemID, today });
    await call(request, "PUT", linkPath, { netWorthCatID: itemID, today, token });
    const november = async () =>
      (await call(request, "GET", "networth")).find(
        (entry) => entry.netWorthCatID === itemID && entry.netWorthDate === "2022-11-30",
      );
    expect((await november()).netWorthAmt).toBe(400);

    // Budget rows: the chip, and nothing opens them for editing
    await page.goto(`/portfolio?account=${accountID}`);
    await page.getByRole("tab", { name: /^Activity/ }).click();
    const depositRow = cardOf(page, `budget-${deposit}`);
    const withdrawalRow = cardOf(page, `budget-${withdrawal}`);
    await expect(depositRow).toContainText("Deposit");
    await expect(depositRow).toContainText("Budget");
    await expect(depositRow).toContainText("$500.00");
    await expect(withdrawalRow).toContainText("Withdrawal");
    await expect(depositRow.getByRole("checkbox")).toBeDisabled();
    await expect(depositRow.getByRole("button")).toHaveCount(0);
    const amountCell = depositRow.locator('[data-field="activityAmount"]');
    await amountCell.dblclick();
    await page.keyboard.press("Enter");
    await expect(depositRow.getByRole("textbox")).toHaveCount(0);

    // A change in the budget reaches the open grid and Net Worth
    await call(request, "PATCH", "transaction", { transactionID: deposit, transactionAmt: -600 });
    await expect(depositRow).toContainText("$600.00");
    expect((await november()).netWorthAmt).toBe(500);
    await call(request, "DELETE", "transaction", { id: withdrawal });
    await expect(withdrawalRow).toHaveCount(0);
    expect((await november()).netWorthAmt).toBe(600);

    // Unlinking: the cash and its Net Worth entries go, the transaction stays
    await page.goto("/settings/accounts");
    await settingsRow.getByRole("button", { name: "Funding envelope" }).click();
    dialog = page.getByRole("dialog", { name: "Funding envelope: Funding account" });
    await expect(dialog).toContainText("Funded by the envelope Funding envelope");
    await dialog.getByRole("button", { name: "Unlink" }).click();
    await expect(dialog).toContainText("will lose this cash history");
    const unlinked = waitForApi(page, "DELETE", fundingPath(accountID));
    await dialog.getByRole("button", { name: "Confirm unlink" }).click();
    await unlinked;
    await expect(dialog).toBeHidden();
    expect((await accountOn(request, accountID)).cash).toBe(0);
    expect(await november()).toBeUndefined();
    const { activities } = await call(request, "GET", "portfolio");
    expect(activities.filter((row) => row.portfolioAccountID === accountID)).toEqual([]);

    await call(request, "DELETE", linkPath);
    await call(request, "DELETE", "networth/category", { id: itemID });
    await removeFunding(request, added, [deposit]);
  });

  test.describe("on a phone", () => {
    const { DEVICES } = require("../support/devices.cjs");
    const cover = DEVICES.find((device) => device.name === "cover");
    test.use({
      viewport: { width: cover.width, height: cover.height },
      isMobile: true,
      hasTouch: true,
    });

    test("a budget card can't be edited, and the account's dialog shows the link", async ({ page, request }) => {
      const added = await addFunding(request, "Phone funding");
      const { categoryID, accountID, deposit, withdrawal } = added;
      await call(request, "PUT", fundingPath(accountID), { categoryID, today });

      await page.goto(`/portfolio?account=${accountID}`);
      await page.getByRole("tab", { name: /^Activity/ }).tap();
      const card = cardOf(page, `budget-${deposit}`);
      await expect(card).toContainText("Budget");
      await card.tap();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await page.goto("/settings/accounts");
      await cardOf(page, `investment-${accountID}`).tap();
      const editDialog = page.getByRole("dialog", { name: "Edit account" });
      await editDialog.getByRole("button", { name: "Funding envelope" }).tap();
      await expect(
        page.getByRole("dialog", { name: "Funding envelope: Phone funding account" }),
      ).toContainText("Funded by the envelope Phone funding envelope");

      await removeFunding(request, added, [deposit, withdrawal]);
    });
  });
});

test("update checks are turned off and on in Settings > Display", { tag: "@settings" }, async ({ page }) => {
  await page.goto("/settings/display");
  const check = page.getByLabel("Check for updates");
  await expect(check).toBeChecked();
  const patched = () =>
    page.waitForResponse((response) => response.url().endsWith("/api/updates") && response.request().method() === "PATCH");
  const turnedOff = patched();
  await check.uncheck();
  expect((await turnedOff).ok()).toBe(true);
  expect(await getJson(page, "updates")).toMatchObject({ enabled: false, latest: null });
  await expect(check).not.toBeChecked();
  // Check now needs the check on
  await expect(page.getByRole("button", { name: "Check now" })).toBeDisabled();
  // Back on for the tests that follow
  const turnedOn = patched();
  await check.check();
  expect((await turnedOn).ok()).toBe(true);
  await expect(check).toBeChecked();

  // Check now asks at once; the mock's newest, 1.0.0, is older than the app
  const checked = page.waitForResponse((response) => response.url().endsWith("/api/updates/check"));
  await page.getByRole("button", { name: "Check now" }).click();
  expect((await checked).ok()).toBe(true);
  await expect(page.getByRole("status").filter({ hasText: "newest version" })).toHaveText(/^You have the newest version \(\d+\.\d+\.\d+\)\.$/);
});

// The user's colours (Settings > Display and updates): saved to the account,
// shown at once, kept after a reload and put back by Reset colours
test("colours: an accent, tinted panels and the dark top bar, saved to the account", { tag: "@settings" }, async ({ page }) => {
  const topBar = page.getByRole("banner");
  const sidebar = page.locator(".MuiDrawer-docked > .MuiDrawer-paper").first();
  const background = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  const saved = () =>
    page.waitForResponse((response) => response.url().endsWith("/api/user/theme") && response.request().method() === "PATCH");
  const choose = async (label, option) => {
    await page.getByRole("combobox", { name: label }).click();
    await page.getByRole("option", { name: option }).click();
  };

  await page.goto("/settings/display");
  const colours = page.getByRole("region", { name: "Colours" });
  await expect.poll(() => background(topBar)).toBe("rgba(46, 125, 50, 0.75)");
  await expect(colours.getByRole("button", { name: "Reset colours" })).toBeDisabled();

  let save = saved();
  await colours.getByRole("button", { name: "Teal" }).click();
  expect((await save).ok()).toBe(true);
  await expect(colours.getByRole("button", { name: "Teal" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => background(topBar)).toBe("rgba(0, 121, 107, 0.75)");
  // The logo's background, a darker teal
  await expect(page.getByRole("img", { name: "logo" }).locator("rect")).toHaveAttribute("fill", "rgb(0, 66, 58)");

  // Picking an accent also tinted the panels (this user never chose them)
  await expect.poll(() => background(sidebar)).toBe("rgb(239, 246, 246)");

  // From the account, not this browser's copy
  await page.evaluate(() => localStorage.removeItem("themeChoices"));
  await page.reload();
  await expect.poll(() => background(topBar)).toBe("rgba(0, 121, 107, 0.75)");
  await expect.poll(() => background(sidebar)).toBe("rgb(239, 246, 246)");

  // The sliders make a colour of their own, saved as the colour the app uses
  save = saved();
  await colours.getByRole("slider", { name: "Hue" }).press("Home");
  expect((await save).ok()).toBe(true);
  const [{ userThemeAccent: own }] = await getJson(page, "user");
  expect(own).toMatch(/^#[0-9a-f]{6}$/);
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(own.slice(start, start + 2), 16));
  await expect.poll(() => background(topBar)).toBe(`rgba(${red}, ${green}, ${blue}, 0.75)`);

  // The dark scheme's top bar is the accent too, until the user picks grey
  await choose("Theme", "Dark");
  await expect.poll(() => background(topBar)).toBe(`rgba(${red}, ${green}, ${blue}, 0.75)`);
  save = saved();
  await choose("Top bar in dark mode", "Grey");
  expect((await save).ok()).toBe(true);
  await expect.poll(() => background(topBar)).toBe("rgba(33, 33, 33, 0.75)");

  save = saved();
  await colours.getByRole("button", { name: "Reset colours" }).click();
  expect((await save).ok()).toBe(true);
  await choose("Theme", "System");
  await expect.poll(() => background(topBar)).toBe("rgba(46, 125, 50, 0.75)");
  await expect.poll(() => background(sidebar)).toBe("rgb(245, 246, 248)");
  const [user] = await getJson(page, "user");
  expect(user).toMatchObject({ userThemeAccent: null, userThemePanels: null, userThemeTopBar: null });
});

// The colour picker: sliders, a light colour adjusted instead of refused, and
// the panels and dark top bar tinted only for a user who never chose them
test.describe("colour picker", { tag: "@settings" }, () => {
  const saved = (page) =>
    page.waitForResponse((response) => response.url().endsWith("/api/user/theme") && response.request().method() === "PATCH");
  const sidebarColour = (page) =>
    page.locator(".MuiDrawer-docked > .MuiDrawer-paper").first().evaluate((element) => getComputedStyle(element).backgroundColor);
  const reset = async (page) => {
    const save = saved(page);
    await page.getByRole("region", { name: "Colours" }).getByRole("button", { name: "Reset colours" }).click();
    await save;
  };

  test("a light colour is adjusted, not refused, and the adjusted colour is saved", async ({ page }) => {
    await page.goto("/settings/display");
    const colours = page.getByRole("region", { name: "Colours" });
    // Yellow (hue 60) at the lightest depth
    const hue = colours.getByRole("slider", { name: "Hue" });
    await hue.press("Home");
    for (let step = 0; step < 6; step++) await hue.press("Shift+ArrowRight");
    const save = saved(page);
    await colours.getByRole("slider", { name: "Depth, from light to dark" }).press("Home");
    expect((await save).ok()).toBe(true);
    await expect(colours.getByText("Adjusted a little so text stays readable.")).toBeVisible();
    const [user] = await getJson(page, "user");
    // Darkened, not the light yellow the sliders were on, with its hue kept (red above green, blue lowest)
    expect(user.userThemeAccent).toMatch(/^#[0-9a-f]{6}$/);
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(user.userThemeAccent.slice(start, start + 2), 16));
    expect(red).toBeLessThan(0xe0);
    expect(blue).toBeLessThan(green);
    await reset(page);
  });

  test("picking a colour tints the panels for a user who never chose, not for one who chose neutral", async ({ page }) => {
    await page.goto("/settings/display");
    const colours = page.getByRole("region", { name: "Colours" });
    await expect.poll(() => sidebarColour(page)).toBe("rgb(245, 246, 248)");
    let save = saved(page);
    await colours.getByRole("button", { name: "Indigo" }).click();
    expect((await save).ok()).toBe(true);
    let [user] = await getJson(page, "user");
    expect(user).toMatchObject({ userThemeAccent: "indigo", userThemePanels: "tinted", userThemeTopBar: "accent" });
    await expect.poll(() => sidebarColour(page)).not.toBe("rgb(245, 246, 248)");
    await reset(page);

    // Neutral chosen on purpose is kept
    save = saved(page);
    await page.getByRole("combobox", { name: "Side panels" }).click();
    await page.getByRole("option", { name: "Tinted with the accent" }).click();
    await save;
    save = saved(page);
    await page.getByRole("combobox", { name: "Side panels" }).click();
    await page.getByRole("option", { name: "Neutral" }).click();
    await save;
    save = saved(page);
    await colours.getByRole("button", { name: "Red" }).click();
    await save;
    [user] = await getJson(page, "user");
    expect(user).toMatchObject({ userThemeAccent: "red", userThemePanels: "neutral", userThemeTopBar: "accent" });
    await reset(page);
  });
});

test("Settings shows what the updater and the backups reported: updates in Display, backups in Backups", { tag: "@settings" }, async ({ page }) => {
  // Many page loads, and Update now waits for the dialog's polls
  test.slow();
  // The files the updater and backup containers would write in the status folder
  const files = ["updater.json", "update.json", "backup.json", "backup-error.json"];
  const write = (name, data) => fs.writeFileSync(path.join(STATUS_DIR, name), JSON.stringify(data));
  const settingsFile = () => fs.readFileSync(path.join(STATUS_DIR, "update-settings"), "utf8");
  const patched = () =>
    page.waitForResponse((response) => response.url().endsWith("/api/updates") && response.request().method() === "PATCH");
  // The heartbeat must be from the last 30 minutes of the backend's real
  // clock (only Luxon and the database are pinned there)
  write("updater.json", { time: new Date().toISOString(), running: "1.0.0" });
  write("update.json", { time: "2022-12-19T08:05:00Z", from: "0.9.0", to: "1.0.0", result: "updated", message: "" });
  write("backup.json", { time: "2022-12-20T08:02:00Z", file: "budget-2022-12-20-0802.sql.gz", kept: 23 });
  try {
    // The install has no time zone yet, so the page reports the browser's once
    const timeZoneSaved = patched();
    await page.goto("/settings/display");
    expect((await timeZoneSaved).request().postDataJSON()).toEqual({ timeZone: "UTC" });

    const section = page.getByRole("region", { name: "Updates", exact: true });
    await expect(section.getByText("Updated to 1.0.0 yesterday")).toBeVisible();
    await expect(section.getByText(/^Last backup/)).toHaveCount(0);
    // The last backup shows in Settings > Backups
    const serverBackups = page.getByRole("region", { name: "Backups on the server" });
    await page.goto("/settings/backups");
    await expect(serverBackups.getByText("Last backup: today, 8:02 a.m. (23 kept in the budget's backups folder)")).toBeVisible();
    await page.goto("/settings/display");

    // AUTO_UPDATE is unset in the e2e backend: off until turned on, which
    // also sends the time zone, and update-settings tells the updater
    const automatic = section.getByLabel("Install updates automatically at night");
    await expect(automatic).not.toBeChecked();
    const turnedOn = patched();
    await automatic.check();
    expect((await turnedOn).request().postDataJSON()).toEqual({ autoUpdate: true, timeZone: "UTC" });
    await expect(automatic).toBeChecked();
    await expect.poll(settingsFile).toBe("autoUpdate=1\ntimeZone=UTC\nlatest=1.0.0\ninstallNow=\n");
    // To look at: the section with the updater and the backups reporting
    await section.screenshot({ path: test.info().outputPath("updates-section.png") });

    // While the update check is off, the switch can't be changed
    const check = section.getByLabel("Check for updates");
    const checkOff = patched();
    await check.uncheck();
    expect((await checkOff).ok()).toBe(true);
    await expect(automatic).toBeDisabled();
    await expect(section.getByText(/^Turn on Check for updates first/)).toBeVisible();
    await expect.poll(settingsFile).toBe("autoUpdate=1\ntimeZone=UTC\nlatest=\ninstallNow=\n");
    const checkOn = patched();
    await check.check();
    expect((await checkOn).ok()).toBe(true);
    await expect(automatic).toBeEnabled();

    // A failed backup newer than the last one shows a warning instead
    write("backup-error.json", { time: "2022-12-20T09:00:00Z", error: "mariadb-dump: Got error: 2002" });
    await page.goto("/settings/backups");
    await expect(serverBackups.getByRole("alert")).toHaveText("The backup today, 9:00 a.m. failed: mariadb-dump: Got error: 2002");
    await expect(serverBackups.getByText(/^Last backup/)).toHaveCount(0);
    await page.goto("/settings/display");

    // An update that didn't start says the budget went back
    write("update.json", { time: "2022-12-20T08:05:00Z", from: "1.0.0", to: "1.1.0", result: "rolled-back", message: "" });
    await page.reload();
    await expect(section.getByRole("alert").filter({ hasText: "went back" })).toHaveText(
      "The update to 1.1.0 didn't start, so the budget went back to 1.0.0. See update.log in the budget's folder.",
    );
    await section.screenshot({ path: test.info().outputPath("updates-section-warnings.png") });

    const turnedOff = patched();
    await automatic.uncheck();
    expect((await turnedOff).request().postDataJSON()).toEqual({ autoUpdate: false });
    await expect(automatic).not.toBeChecked();

    // Update now, with nightly installs off: the updater says 0.9.0 runs and
    // the mock's newest is 1.0.0. The request reaches update-settings, and
    // the dialog waits for the updater's result (it polls every 5 seconds).
    const updateResult = (result) =>
      write("update.json", { time: new Date().toISOString(), from: "0.9.0", to: "1.0.0", result, message: "" });
    write("updater.json", { time: new Date().toISOString(), running: "0.9.0" });
    await page.reload();
    await expect(section.getByText("Version 1.0.0 is available.")).toBeVisible();
    await section.getByRole("button", { name: "Update now" }).click();
    const dialog = page.getByRole("dialog", { name: "Install version 1.0.0 now?" });
    await expect(dialog).toContainText("A backup is made first");
    await dialog.getByRole("button", { name: "Update now" }).click();
    const updating = page.getByRole("dialog", { name: "Updating to 1.0.0…" });
    await expect(updating).toBeVisible();
    await expect.poll(settingsFile).toBe("autoUpdate=0\ntimeZone=UTC\nlatest=1.0.0\ninstallNow=1.0.0\n");
    // It can't be closed while the update runs
    await page.keyboard.press("Escape");
    await expect(updating).toBeVisible();
    await expect(updating.getByRole("button", { name: "Close" })).toHaveCount(0);
    await updating.screenshot({ path: test.info().outputPath("update-now-updating.png") });
    // The version went back: its message, and the request ends
    updateResult("rolled-back");
    const failed = page.getByRole("dialog", { name: "The update didn't finish" });
    await expect(failed.getByRole("alert")).toHaveText(
      "The update to 1.0.0 didn't start, so the budget went back to 0.9.0. See update.log in the budget's folder.",
      { timeout: 15_000 },
    );
    await failed.getByRole("button", { name: "Close" }).click();
    await expect(failed).toHaveCount(0);
    await expect.poll(settingsFile).toBe("autoUpdate=0\ntimeZone=UTC\nlatest=1.0.0\ninstallNow=\n");
    // Updated: the dialog says so and reloads into the new version (the
    // reload itself is checked by hand: the dev server has no new one)
    await section.getByRole("button", { name: "Update now" }).click();
    await page.getByRole("dialog", { name: "Install version 1.0.0 now?" }).getByRole("button", { name: "Update now" }).click();
    await expect(updating).toBeVisible();
    updateResult("updated");
    await expect(page.getByRole("dialog", { name: "Updated to 1.0.0" })).toContainText("Reloading into the new version", {
      timeout: 15_000,
    });
  } finally {
    for (const name of files) fs.rmSync(path.join(STATUS_DIR, name), { force: true });
  }
  // Without the updater and backups the section has only the update check,
  // and Backups no last backup
  await page.goto("/settings/display");
  await expect(page.getByLabel("Check for updates")).toBeChecked();
  await expect(page.getByLabel("Install updates automatically at night")).toHaveCount(0);
  await page.goto("/settings/backups");
  await expect(page.getByRole("region", { name: "Backups on the server" }).getByText(/^Last backup/)).toHaveCount(0);
});

// The starter accounts and envelopes start with an emoji, which needs the
// tables' utf8mb4 (four-byte characters, and a variation selector in 🍽️).
// An envelope and an account get one, are read back from the API and shown
// by their pages, then get their names back.
// Settings > Backups (docs/features/device-backups.md): the household's
// passphrase, then a backup downloaded encrypted with it. The backups are the
// e2e backend's made-up ones (BACKUP_FILES).
test("a passphrase is set in Settings > Backups, and a downloaded backup decrypts with it", { tag: "@settings" }, async ({ page }) => {
  const passphrase = "correct horse battery staple";
  await page.goto("/settings/backups");
  const list = page.getByRole("region", { name: "Backups on the server" });
  const download = list.getByRole("link", { name: /^Download the backup from/ }).first();
  await expect(list.getByText("today, 3:02 a.m.")).toBeVisible();
  await expect(list.getByText("yesterday, 10:10 p.m. (before 2.34.3)")).toBeVisible();
  await expect(download).toHaveAttribute("aria-disabled", "true");

  await page.getByRole("button", { name: "Set a passphrase" }).click();
  const dialog = page.getByRole("dialog", { name: "Set a passphrase" });
  await dialog.getByLabel("Passphrase", { exact: true }).fill("too short");
  await dialog.getByRole("button", { name: "Save passphrase" }).click();
  await expect(dialog.getByText("The two don't match.")).toBeVisible();
  await dialog.getByLabel("Passphrase", { exact: true }).fill(passphrase);
  await dialog.getByLabel("Passphrase again").fill(passphrase);
  const saved = page.waitForResponse((response) => response.url().endsWith("/api/backups/passphrase"));
  await dialog.getByRole("button", { name: "Save passphrase" }).click();
  expect((await saved).ok()).toBe(true);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Change passphrase" })).toBeVisible();
  await expect(page.getByText(/^Set today, /)).toBeVisible();

  const downloadEvent = page.waitForEvent("download");
  await download.click();
  const file = await downloadEvent;
  expect(file.suggestedFilename()).toBe(`${BACKUP_FILES[0].name}.enc`);
  const encrypted = fs.readFileSync(await file.path());
  const plain = zlib.gunzipSync(await decryptBackup(encrypted, passphrase)).toString();
  expect(plain).toBe(`-- MariaDB dump of ${BACKUP_FILES[0].name}\n`);
  await expect(decryptBackup(encrypted, "not the passphrase")).rejects.toThrow(/Wrong passphrase/);
});

// Copies on this device (phase 2): with the passphrase set by the test
// before, opening Settings > Backups copies the newest backup into the
// browser's own storage and reports it; Save to a file gives the encrypted
// copy, and turning copies off deletes them.
test("this device keeps a copy of the newest backup, and turning it off deletes it", { tag: "@settings" }, async ({ page }) => {
  const passphrase = "correct horse battery staple";
  const [newest] = BACKUP_FILES;
  await page.goto("/settings/backups");
  const copies = page.getByRole("list", { name: "Copies on this device" });
  await expect(copies.getByRole("listitem")).toHaveCount(1);
  await expect(copies).toContainText("today, 3:02 a.m.");
  // Earlier tests' browsers are other devices
  const thisDevice = page.getByRole("region", { name: "Copies on devices" }).getByRole("listitem").filter({ hasText: "this device" });
  await expect(thisDevice).toHaveText(
    new RegExp(`^Chrome on \\w+ \\(${TEST_USER_EMAIL}\\) · this deviceNewest copy from today, 3:02 a.m. · 1 copy · checked today`),
  );

  // The copy is the encrypted file, in a folder for this install
  const { installID } = await getJson(page, "backups");
  const stored = await page.evaluate(async (folder) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("backups");
    const names = [];
    for await (const name of (await root.getDirectoryHandle(folder)).keys()) names.push(name);
    return names;
  }, installID);
  expect(stored).toEqual([`${newest.name}.enc`]);

  const downloadEvent = page.waitForEvent("download");
  await copies.getByRole("button", { name: "Save the copy from today, 3:02 a.m. to a file" }).click();
  const file = await downloadEvent;
  expect(file.suggestedFilename()).toBe(`${newest.name}.enc`);
  const plain = zlib.gunzipSync(await decryptBackup(fs.readFileSync(await file.path()), passphrase)).toString();
  expect(plain).toBe(`-- MariaDB dump of ${newest.name}\n`);

  await page.getByLabel("Keep copies on this device").uncheck();
  await expect(copies).toBeHidden();
  await expect(thisDevice).toContainText("No copies");
  const left = await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("backups");
    const names = [];
    for await (const name of root.keys()) names.push(name);
    return names;
  });
  expect(left).toEqual(["device.json"]);
});

// Restore (phase 3), up to the hand-over: the backend writes the backup and
// the request into the status folder and closes the API, and the test plays
// the backup container, answering that the restore failed (a restore that
// works restarts the backend, which the e2e run can't). The backup.sh side is
// checked against a real Docker (docs/features/device-backups.md).
test.describe("restoring a backup in Settings > Backups", { tag: "@settings" }, () => {
  // While the restore runs, the API answers 503; the wrong passphrase is a 400
  test.use({ allowedProblems: /HTTP 503|status of 503|HTTP 400: POST .*restore\/server|status of 400 .*restore\/server/ });

  test("hands the backup to the backup service, which says it failed", async ({ page }) => {
    test.slow();
    const passphrase = "correct horse battery staple";
    const [newest] = BACKUP_FILES;
    const statusFile = (name) => path.join(STATUS_DIR, name);
    await page.goto("/settings/backups");
    await page.getByRole("button", { name: "Restore the backup from today, 3:02 a.m." }).click();
    const dialog = page.getByRole("dialog", { name: "Restore a backup" });
    await expect(dialog).toContainText("replaces the whole budget with the backup from today, 3:02 a.m.");
    await dialog.getByLabel("Passphrase").fill("not the passphrase");
    await expect(dialog.getByRole("button", { name: "Restore" })).toBeDisabled();
    await dialog.getByLabel('Type "restore" to go ahead').fill("restore");
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(/Wrong passphrase\.$/);

    await dialog.getByLabel("Passphrase").fill(passphrase);
    await dialog.getByRole("button", { name: "Restore" }).click();
    await expect(dialog.getByRole("status")).toContainText("Restoring…");
    // Their code for a new passkey, kept by the tab, and only its hash here
    const code = await page.evaluate(() => sessionStorage.getItem("restoreCode"));
    expect(code).toMatch(/^[\w-]{43}$/);
    expect(JSON.parse(fs.readFileSync(statusFile("restore-code.json"), "utf8"))).toEqual({
      hash: crypto.createHash("sha256").update(code).digest("hex"),
      expires: expect.any(String),
    });
    // The backup, unpacked by the backend, and the request beside it
    const request = JSON.parse(fs.readFileSync(statusFile("restore-request.json"), "utf8"));
    expect(request).toEqual({ time: expect.any(String), by: TEST_USER_EMAIL });
    expect(zlib.gunzipSync(fs.readFileSync(statusFile("restore/incoming.sql.gz"))).toString()).toBe(
      `-- MariaDB dump of ${newest.name}\n`,
    );
    // Closed meanwhile, except for the restore's status
    expect((await page.request.get(`http://localhost:${BACKEND_PORT}/api/backups`)).status()).toBe(503);
    expect(await (await page.request.get(`http://localhost:${BACKEND_PORT}/api/restore-status`)).json()).toEqual({
      state: "restoring",
    });

    // The backup container's answer
    fs.writeFileSync(
      statusFile("restore.json"),
      // Dated on the test's day, as the browser's clock is
      JSON.stringify({ time: "2022-12-20T15:00:00Z", request: request.time, result: "failed", error: "ERROR 1064 at line 2" }),
    );
    fs.rmSync(statusFile("restore-request.json"));
    fs.rmSync(statusFile("restore/incoming.sql.gz"));
    try {
      await expect(dialog.getByRole("status")).toContainText("The restore didn't work, and the budget is as it was", {
        timeout: 15_000,
      });
      expect(fs.existsSync(statusFile("restore-code.json"))).toBe(false);
      await dialog.getByRole("button", { name: "Reload the app" }).click();
      await page.goto("/settings/backups");
      await expect(page.getByRole("region", { name: "Backups on the server" }).getByRole("alert")).toHaveText(
        "The restore today, 3:00 p.m. didn't work, and the budget stayed as it was: ERROR 1064 at line 2",
      );
    } finally {
      fs.rmSync(statusFile("restore.json"), { force: true });
    }
  });
});

test("names with an emoji are saved and shown as typed", { tag: "@getting-started" }, async ({ page }) => {
  const rename = (url, body) => page.request.patch(`/api/${url}`, { data: body });
  const envelope = (await getJson(page, "category")).find((row) => row.categoryID === 5);
  const account = (await getJson(page, "account")).find((row) => row.accountID === 3);
  const envelopeName = `🍽️ ${envelope.categoryName}`;
  const accountName = `💳 ${account.accountName}`;
  try {
    expect((await rename("category", { categoryID: 5, categoryName: envelopeName })).ok()).toBe(true);
    expect((await rename("account", { accountID: 3, accountName })).ok()).toBe(true);
    expect((await getJson(page, "category")).find((row) => row.categoryID === 5).categoryName).toBe(envelopeName);
    expect((await getJson(page, "account")).find((row) => row.accountID === 3).accountName).toBe(accountName);

    await page.goto("/settings/budget");
    await expect(page.getByRole("gridcell", { name: envelopeName, exact: true })).toBeVisible();
    await page.goto("/settings/accounts");
    await expect(page.getByRole("gridcell", { name: accountName, exact: true })).toBeVisible();
  } finally {
    await rename("category", { categoryID: 5, categoryName: envelope.categoryName });
    await rename("account", { accountID: 3, accountName: account.accountName });
  }
});

test.describe("importing a bank's CSV file", { tag: "@transactions" }, () => {
  const NAME = "Import Chequing";
  let accountID;
  const csv = (name, lines) => ({ name, mimeType: "text/csv", buffer: Buffer.from(lines.join("\n")) });
  // Date, description, money out, money in, balance; newest first
  const NOVEMBER = "11/20/2022,FRESHMART #12 DOWNTOWN,50.00,,1000.00";
  const FIRST = csv("first.csv", [
    "12/17/2022,PAYROLL,,520.00,1490.00",
    "12/17/2022,CORNER KIOSK #22,10.00,,970.00",
    "12/16/2022,CORNER KIOSK #7,20.00,,980.00",
    NOVEMBER,
  ]);
  const SECOND = csv("second.csv", [
    "12/19/2022,CORNER KIOSK #3,5.00,,1485.00",
    "12/17/2022,PAYROLL,,520.00,1490.00",
    "12/17/2022,CORNER KIOSK #22,10.00,,970.00",
  ]);
  const openImport = async (page, file) => {
    await page.getByLabel("CSV file to import").setInputFiles(file);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    return dialog;
  };
  const balances = async (page) => {
    const [accounts, transactions, transfers] = await Promise.all(
      ["account", "transaction", "envelope-transfer"].map((url) => getJson(page, url)),
    );
    const cents = (value) => Math.round(value * 100) / 100;
    const own = transactions.filter((row) => row.accountID === accountID);
    const groceries = [
      ...transactions.filter((row) => row.categoryID === 5).map((row) => row.transactionAmt),
      ...transfers.filter((row) => row.toCategoryID === 5).map((row) => row.catTranAmt),
      ...transfers.filter((row) => row.fromCategoryID === 5).map((row) => -row.catTranAmt),
    ];
    const { startTransactionID } = accounts.find((row) => row.accountID === accountID);
    return {
      count: own.length,
      account: cents(own.reduce((sum, row) => sum + row.transactionAmt, 0)),
      start: own.find((row) => row.transactionID === startTransactionID).transactionAmt,
      groceries: cents(groceries.reduce((sum, amount) => sum + amount, 0)),
    };
  };

  test("the first file asks for its account and new places, and undoes in one step", async ({ page }) => {
    const created = await page.request.post("/api/account", {
      data: { accountName: NAME, accountHidden: 0, startingBalance: 1000, startingDate: "2022-12-15" },
    });
    expect(created.ok()).toBe(true);
    accountID = (await created.json()).insertId;
    const before = await balances(page);
    expect(before).toMatchObject({ count: 1, account: 1000, start: 1000 });

    await page.goto("/transactions");
    const dialog = await openImport(page, FIRST);
    await expect(dialog.getByText("4 transactions", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: NAME }).click();
    await expect(dialog.getByText("$1,490.00", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Matches your bank’s file")).toBeVisible();
    await expect(dialog.getByText(/1 is history: it happened before Dec 15/)).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Choose 1 more envelope" })).toBeDisabled();
    // One choice for both visits
    await dialog.getByRole("button", { name: "CORNER KIOSK: more envelopes" }).click();
    const search = page.getByRole("combobox", { name: "Search envelopes" });
    await search.fill("dining");
    await expect(page.getByRole("option")).toHaveCount(1);
    await search.press("Enter");
    await expect(search).toBeHidden();
    await expect(dialog.getByRole("button", { name: "CORNER KIOSK: Dining Out" })).toBeVisible();

    // Left out, the place stays where it was, and an envelope brings it back
    await dialog.getByRole("button", { name: "CORNER KIOSK: leave out" }).click();
    await expect(dialog.getByRole("button", { name: "Add 2 transactions" })).toBeEnabled();
    await expect(dialog.getByText(/^You left out 2\./)).toBeVisible();
    await dialog.getByRole("button", { name: "CORNER KIOSK: more envelopes" }).click();
    // Escape closes the search, not the import
    await search.press("Escape");
    await expect(search).toBeHidden();
    await dialog.getByRole("button", { name: "CORNER KIOSK: more envelopes" }).click();
    await page.getByRole("option", { name: /^Dining Out/ }).click();
    const saved = waitForApi(page, "POST", "transaction/import");
    await dialog.getByRole("button", { name: "Add 4 transactions" }).click();
    await saved;
    await expect(dialog).toBeHidden();

    // November is history: neither balance moves for it
    const after = await balances(page);
    expect(after).toEqual({ count: 5, account: 1490, start: 1050, groceries: before.groceries });

    const undone = waitForApi(page, "DELETE", "transaction/import");
    await page.getByRole("alert").getByRole("button", { name: "Undo" }).click();
    await undone;
    await expect(page.getByRole("alert")).toContainText("Undid: import 4 transactions");
    expect(await balances(page)).toEqual(before);
    await undoRedo(page, "Redo", "POST", "transaction/import");
    expect(await balances(page)).toEqual(after);
  });

  test("the next file goes straight to its account, without what is there", async ({ page }) => {
    await page.goto("/transactions");
    await expect(page.getByRole("button", { name: "import CSV" })).toBeVisible();
    // Dropped on the page this time
    const dataTransfer = await page.evaluateHandle((text) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([text], "second.csv", { type: "text/csv" }));
      return transfer;
    }, SECOND.buffer.toString());
    await page.dispatchEvent("body", "dragover", { dataTransfer });
    await expect(page.getByText("Drop to import")).toBeVisible();
    await page.dispatchEvent("body", "drop", { dataTransfer });
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveText(NAME);
    await expect(dialog.getByText("2 are already here, so they are left out.")).toBeVisible();
    await expect(dialog.getByText("Matches your bank’s file")).toBeVisible();
    // The kiosk went to Dining Out last time
    await dialog.getByRole("button", { name: "See every transaction" }).click();
    await expect(dialog.getByRole("button", { name: "Dining Out" })).toBeVisible();
    const saved = waitForApi(page, "POST", "transaction/import");
    await dialog.getByRole("button", { name: "Add 1 transaction" }).click();
    await saved;
    const after = await balances(page);
    expect(after).toMatchObject({ count: 6, account: 1485, start: 1050 });

    // An unrelated change later, only the import is undone
    await shopRow(page).getByRole("gridcell").nth(6).dblclick();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("After the import");
    const edited = waitForApi(page, "PATCH", "transaction");
    await saveRowByClickingAway(page);
    await edited;
    const undoFromList = async (name, method, path) => {
      await page.getByRole("button", { name: "Recent changes" }).click();
      const undone = waitForApi(page, method, path);
      await page.getByRole("dialog", { name: "Recent changes" }).getByRole("button", { name }).click();
      await undone;
    };
    await undoFromList("Undo import 1 transaction", "DELETE", "transaction/import");
    expect(await balances(page)).toMatchObject({ count: 5, account: 1490, start: 1050 });
    await expect(shopRow(page)).toContainText("After the import");
    await undoRedo(page, "Redo", "POST", "transaction/import");
    expect(await balances(page)).toEqual(after);
    await undoFromList(/^Undo edit transaction/, "PATCH", "transaction");
    await expect(shopRow(page)).not.toContainText("After the import");
  });

  test("a pending bill entered ahead takes the file's amount, and gets its own back on undo", async ({ page }) => {
    const { insertId } = await (
      await page.request.post("/api/transaction", {
        data: { transactionDate: "2022-12-21", transactionAmt: -80, categoryID: 4, accountID, vendorID: 3, transactionPending: 1 },
      })
    ).json();
    const bill = async () => (await getJson(page, "transaction")).find((row) => row.transactionID === insertId);
    await page.goto("/transactions");
    const dialog = await openImport(
      page,
      csv("bill.csv", [
        "12/20/2022,CORNER KIOSK #9,1.00,,1401.85",
        "12/19/2022,NORTHWIND INTERNET 5512,82.15,,1402.85",
      ]),
    );
    await expect(dialog.getByText("Did you already add this?")).toBeVisible();
    await expect(dialog.getByText("Bank: Dec 19. Here: Internet, -$80.00, Dec 21. It becomes -$82.15.")).toBeVisible();
    await expect(dialog.getByText("Matches your bank’s file")).toBeVisible();
    const saved = waitForApi(page, "POST", "transaction/import");
    await dialog.getByRole("button", { name: "Add 1 transaction" }).click();
    await saved;
    expect(await bill()).toMatchObject({ transactionAmt: -82.15, transactionPending: 0, transactionDate: "2022-12-21" });
    const undone = waitForApi(page, "DELETE", "transaction/import");
    await page.getByRole("alert").getByRole("button", { name: "Undo" }).click();
    await undone;
    expect(await bill()).toMatchObject({ transactionAmt: -80, transactionPending: 1 });
    await undoRedo(page, "Redo", "POST", "transaction/import");
    expect(await bill()).toMatchObject({ transactionAmt: -82.15, transactionPending: 0 });
    await undoRedo(page, "Undo", "DELETE", "transaction/import");
    await page.request.delete("/api/transaction", { data: { id: insertId } });
  });

  test("deleting an old transaction by hand says the starting balance changed", async ({ page }) => {
    await page.goto("/transactions");
    // The starting balance moved to that day too
    const old = row(page, "Sun, Nov 20, 2022").filter({ hasText: "-$50.00" });
    await old.getByRole("button", { name: "more" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(page.getByRole("alert")).toContainText(
      `${NAME}'s balance hasn't changed.`,
    );
    expect(await balances(page)).toMatchObject({ count: 5, account: 1485, start: 1000 });
    await undoRedo(page, "Undo", "POST");
    expect(await balances(page)).toMatchObject({ count: 6, account: 1485, start: 1050 });

    // Its transactions are the newest, and later tests expect Chequing's to be
    const { startTransactionID } = (await getJson(page, "account")).find((row) => row.accountID === accountID);
    const ids = (await getJson(page, "transaction"))
      .filter((row) => row.accountID === accountID && row.transactionID !== startTransactionID)
      .map((row) => row.transactionID);
    expect((await page.request.delete("/api/transaction", { data: { ids } })).ok()).toBe(true);
  });
});

// Just added and pending transactions are held at the top of the table
// (Pages/Transactions/useTopRows.js), whatever its page, sort or search is.
test.describe("the top of the Transactions table", { tag: "@transactions" }, () => {
  // Pinned rows are outside the table's own rows
  const topRows = (page) => page.locator(".MuiDataGrid-pinnedRows--top [role=row]");
  const topRow = (page, id) => page.locator(`.MuiDataGrid-pinnedRows--top [role="row"][data-id="${id}"]`);
  const tableRow = (page, id) => page.locator(`.MuiDataGrid-virtualScrollerRenderZone [role="row"][data-id="${id}"]`);
  const pendingLine = (page) => page.getByRole("button", { name: /\d+ pending/ });
  const upcomingLine = (page) => page.getByRole("button", { name: /\d+ upcoming/ });
  const stored = async (page) => (await page.request.get("/api/transaction")).json();
  const open = async (page) => {
    await page.goto("/transactions");
    await expect(page.getByRole("button", { name: "add row" })).toBeVisible();
    await expect(tableRow(page, 31)).toBeVisible();
  };
  // Made over the API: a transaction for one test, removed after it
  const made = [];
  const make = async (page, values) => {
    const response = await page.request.post("/api/transaction", {
      data: { transactionAmt: -20, categoryID: 6, accountID: 1, vendorID: 2, transactionPending: 0, ...values },
    });
    const { insertId } = await response.json();
    made.push(insertId);
    return insertId;
  };
  test.afterEach(async ({ page }) => {
    // Off the page first: a row deleted within milliseconds of a section
    // folding can make MUI log "No row with id" (KNOWN_ISSUES.md)
    await page.goto("about:blank");
    for (const row of await stored(page))
      if (made.includes(row.transactionID) || row.transactionMemo === "Top row")
        await page.request.delete("/api/transaction", { data: { id: row.transactionID } });
    made.length = 0;
  });

  // Fills in the row being added, dated long before the page's own rows
  const fillNewRow = async (page) => {
    const editing = page.locator(".MuiDataGrid-row--editing");
    await expect(editing).toHaveCount(1);
    await expect(editing).toBeInViewport();
    const field = (name) => editing.locator(`[data-field="${name}"]`);
    await field("transactionAmt").getByRole("textbox").fill("-12.34");
    await field("categoryID").getByRole("combobox").click();
    await page.getByRole("option", { name: "Dining Out", exact: true }).click();
    await field("accountID").getByRole("combobox").click();
    await page.getByRole("option", { name: "Chequing", exact: true }).click();
    await field("transactionMemo").getByRole("textbox").fill("Top row");
    const day = field("transactionDate").getByRole("spinbutton", { name: "Day" });
    await day.click();
    await page.keyboard.type("02");
    const saved = waitForApi(page, "POST", "transaction");
    await page.waitForTimeout(500); // the text editor debounces input
    await page.keyboard.press("Enter");
    await saved;
  };

  test("a new transaction stays at the top on another page, sorted or searching, until Done", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Go to next page" }).click();
    await page.getByRole("columnheader", { name: "Amount" }).click();
    await page.getByRole("textbox", { name: "Search transactions" }).fill("rent");
    await expect(page.getByText(/of 4$/)).toBeVisible();

    await page.getByRole("button", { name: "add row" }).click();
    await fillNewRow(page);
    await expect(page.getByText("Just added · 1")).toBeVisible();
    await expect(topRows(page)).toHaveCount(1);
    await expect(topRows(page)).toContainText("Dec 02, 2022");
    await expect(topRows(page)).toContainText("-$12.34");
    await expect(page.getByText(/of 4$/)).toBeVisible();

    await page.getByRole("button", { name: "Clear transaction search" }).click();
    await page.getByRole("button", { name: "Reset view" }).click();
    await expect(topRows(page)).toHaveCount(1);
    await page.getByRole("button", { name: "Done with just added" }).click();
    await expect(topRows(page)).toHaveCount(0);
    await expect(page.getByText("Just added")).toHaveCount(0);
    // Its own place: below Dec 3's shop, above Dec 1's rent
    const placed = page.locator(".MuiDataGrid-virtualScrollerRenderZone [role=row]").filter({ hasText: "Top row" });
    await expect(placed).toHaveCount(1);
    const dates = await page
      .locator('.MuiDataGrid-virtualScrollerRenderZone [role=row] [data-field="transactionDate"]')
      .allTextContents();
    const index = dates.findIndex((date) => date.includes("Dec 02,"));
    expect(dates[index - 1]).toContain("Dec 03,");
    expect(dates[index + 1]).toContain("Dec 01,");
  });

  test("undo and redo take a just added transaction away and bring it back to the top", async ({ page }) => {
    await open(page);
    const before = (await stored(page)).length;
    await page.getByRole("button", { name: "add row" }).click();
    await fillNewRow(page);
    await expect(topRows(page)).toHaveCount(1);
    await undoRedo(page, "Undo", "DELETE");
    await expect(topRows(page)).toHaveCount(0);
    expect(await stored(page)).toHaveLength(before);
    await undoRedo(page, "Redo", "POST");
    await expect(topRows(page)).toHaveCount(1);
    await expect(topRows(page)).toContainText("Top row");

    // Deleting it from the top, and back
    await topRows(page).getByRole("button", { name: "more" }).click();
    const deleted = waitForApi(page, "DELETE", "transaction");
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await deleted;
    await expect(topRows(page)).toHaveCount(0);
    await undoRedo(page, "Undo", "POST");
    await expect(topRows(page)).toHaveCount(1);
  });

  test("Escape removes a new row from the top while a search is on", async ({ page }) => {
    await open(page);
    await page.getByRole("textbox", { name: "Search transactions" }).fill("rent");
    await page.getByRole("button", { name: "add row" }).click();
    await expect(topRows(page)).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(topRows(page)).toHaveCount(0);
    await expect(page.getByText("Just added")).toHaveCount(0);
  });

  test("the pending line opens the oldest first, and clearing one puts it back in its place", async ({ page }) => {
    await open(page);
    const old = await make(page, { transactionDate: "2022-11-20", transactionPending: 1 });
    await expect(pendingLine(page)).toHaveText("2 pending · -$62.18 · oldest 30 days");
    await expect(pendingLine(page)).toHaveAttribute("aria-expanded", "false");
    // Folded, a pending row is where its date puts it
    await expect(tableRow(page, 31)).toBeVisible();

    await pendingLine(page).click();
    await expect(pendingLine(page)).toHaveAttribute("aria-expanded", "true");
    await expect(topRows(page)).toHaveCount(2);
    await expect(topRows(page).first()).toHaveAttribute("data-id", String(old));
    await expect(tableRow(page, 31)).toHaveCount(0);

    const cleared = waitForApi(page, "PATCH", "transaction");
    await topRow(page, old).getByRole("button", { name: "Mark cleared" }).click();
    await cleared;
    await expect(pendingLine(page)).toHaveText("1 pending · -$42.18 · oldest 1 day");
    await expect(topRows(page)).toHaveCount(1);
    expect((await stored(page)).find((row) => row.transactionID === old).transactionPending).toBe(0);

    await undoRedo(page, "Undo");
    await expect(topRow(page, old)).toBeVisible();

    // A search is answered by the table alone
    await page.getByRole("textbox", { name: "Search transactions" }).fill("Pending card");
    await expect(tableRow(page, 31)).toBeVisible();
    await expect(topRows(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Clear transaction search" }).click();
    await expect(topRows(page)).toHaveCount(2);

    await pendingLine(page).click();
    await expect(topRows(page)).toHaveCount(0);
    await expect(tableRow(page, 31)).toBeVisible();
  });

  test("another session's edit and delete reach a row at the top", async ({ page }) => {
    await open(page);
    const old = await make(page, { transactionDate: "2022-12-10", transactionPending: 1 });
    await pendingLine(page).click();
    await expect(topRow(page, old)).toContainText("-$20.00");
    await page.request.patch("/api/transaction", {
      data: { ...(await stored(page)).find((row) => row.transactionID === old), transactionAmt: -21 },
    });
    await expect(topRow(page, old)).toContainText("-$21.00");
    await page.request.delete("/api/transaction", { data: { id: old } });
    await expect(topRow(page, old)).toHaveCount(0);
    await expect(pendingLine(page)).toHaveText("1 pending · -$42.18 · oldest 1 day");
  });

  test("more pending ones than fit have pages, and those on another page aren't in the table", async ({ page }) => {
    await open(page);
    for (let day = 1; day <= 5; day++)
      await make(page, { transactionDate: `2022-12-0${day}`, transactionPending: 1 });
    const newest = await make(page, { transactionDate: "2022-12-20", transactionPending: 1, transactionMemo: "Newest one" });
    await expect(tableRow(page, newest)).toBeVisible();
    await expect(pendingLine(page)).toContainText("7 pending");
    await pendingLine(page).click();
    await expect(page.getByText("1–5 of 7")).toBeVisible();
    await expect(topRows(page)).toHaveCount(5);
    await expect(tableRow(page, 31)).toHaveCount(0);
    await expect(tableRow(page, newest)).toHaveCount(0);
    await expect(page.locator('.MuiDataGrid-virtualScrollerRenderZone [role="row"]').first()).not.toHaveClass(/tint-warning/);

    // An export still has them
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    expect(fs.readFileSync(await (await downloadEvent).path(), "utf8")).toContain("Newest one");

    await page.getByRole("button", { name: "Next pending" }).click();
    await expect(page.getByText("6–7 of 7")).toBeVisible();
    await expect(topRow(page, 31)).toBeVisible();
    await expect(topRow(page, newest)).toBeVisible();

    // Deleted elsewhere while on the other page
    await page.getByRole("button", { name: "Previous pending" }).click();
    await expect(page.getByText("1–5 of 7")).toBeVisible();
    await expect(topRow(page, newest)).toHaveCount(0);
    await page.request.delete("/api/transaction", { data: { id: newest } });
    await expect(page.getByText("1–5 of 6")).toBeVisible();

    // Folded, they are in their places again
    await pendingLine(page).click();
    await expect(tableRow(page, 31)).toBeVisible();
  });

  test("pending ones dated ahead wait behind the upcoming line until their day", async ({ page }) => {
    await open(page);
    const later = await make(page, { transactionDate: "2023-01-15", transactionPending: 1, transactionMemo: "Not due yet" });
    const tomorrow = await make(page, { transactionDate: "2022-12-21", transactionPending: 1, transactionAmt: -30 });
    await expect(upcomingLine(page)).toHaveText("2 upcoming · -$50.00 · next Dec 21");
    await expect(pendingLine(page)).toHaveText("1 pending · -$42.18 · oldest 1 day");
    await expect(tableRow(page, later)).toHaveCount(0);
    await expect(tableRow(page, tomorrow)).toHaveCount(0);

    // Also right after the page loads
    await page.reload();
    await expect(tableRow(page, 31)).toBeVisible();
    await expect(upcomingLine(page)).toContainText("2 upcoming");
    await expect(tableRow(page, tomorrow)).toHaveCount(0);

    // Soonest first, and one line open at a time
    await pendingLine(page).click();
    await expect(topRow(page, 31)).toBeVisible();
    await upcomingLine(page).click();
    await expect(topRows(page)).toHaveCount(2);
    await expect(topRows(page).first()).toHaveAttribute("data-id", String(tomorrow));
    await expect(pendingLine(page)).toHaveAttribute("aria-expanded", "false");
    await expect(tableRow(page, 31)).toBeVisible();
    await upcomingLine(page).click();
    await expect(topRows(page)).toHaveCount(0);
    await expect(tableRow(page, later)).toHaveCount(0);

    // A search finds them, and an export has them
    await page.getByRole("textbox", { name: "Search transactions" }).fill("Not due yet");
    await expect(tableRow(page, later)).toBeVisible();
    await expect(upcomingLine(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Clear transaction search" }).click();
    await expect(tableRow(page, later)).toHaveCount(0);
    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    expect(fs.readFileSync(await (await downloadEvent).path(), "utf8")).toContain("Not due yet");

    // Mark cleared takes one out of the line, and undo puts it back
    await upcomingLine(page).click();
    const cleared = waitForApi(page, "PATCH", "transaction");
    await topRow(page, tomorrow).getByRole("button", { name: "Mark cleared" }).click();
    await cleared;
    await expect(upcomingLine(page)).toHaveText("1 upcoming · -$20.00 · next Jan 15, 2023");
    await expect(tableRow(page, tomorrow)).toBeVisible();
    await undoRedo(page, "Undo");
    await expect(topRow(page, tomorrow)).toBeVisible();

    // Arrow Down on the page's last row stays on it, instead of going to a hidden one
    await upcomingLine(page).click();
    const lastCell = page.locator('.MuiDataGrid-virtualScrollerRenderZone [role="row"]').last().locator('[data-field="transactionMemo"]');
    await lastCell.click();
    await page.keyboard.press("ArrowDown");
    await expect(lastCell).toBeFocused();
    await expect(lastCell).toHaveAttribute("tabindex", "0");
    await upcomingLine(page).click();

    // Deleted elsewhere while folded
    await upcomingLine(page).click();
    await expect(topRows(page)).toHaveCount(0);
    await page.request.delete("/api/transaction", { data: { id: later } });
    await expect(upcomingLine(page)).toHaveText("1 upcoming · -$30.00 · next Dec 21");

    // The next day, on coming back to the open app, it is an ordinary pending one
    await page.clock.setFixedTime(new Date("2022-12-21T09:00:00"));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(pendingLine(page)).toHaveText("2 pending · -$72.18 · oldest 2 days");
    await expect(upcomingLine(page)).toHaveCount(0);
    await expect(tableRow(page, tomorrow)).toBeVisible();
  });

  test("grouping the table puts the rows at the top back, so its groups are whole", async ({ page }) => {
    await open(page);
    await pendingLine(page).click();
    await expect(topRow(page, 31)).toBeVisible();
    await page.getByRole("columnheader", { name: "Envelope" }).hover();
    await page.getByRole("columnheader", { name: "Envelope" }).getByRole("button", { name: /menu/i }).click();
    await page.getByRole("menuitem", { name: "Group by Envelope" }).click();
    await expect(topRows(page)).toHaveCount(0);
    await expect(pendingLine(page)).toHaveCount(0);
    const count = (await stored(page)).filter((row) => row.categoryID === 6).length;
    await expect(page.getByText(`Dining Out (${count})`)).toBeVisible();
    await page.getByRole("button", { name: "Reset view" }).click();
    await expect(topRow(page, 31)).toBeVisible();
  });

  test.describe("on a phone", () => {
    const { DEVICES } = require("../support/devices.cjs");
    const cover = DEVICES.find((device) => device.name === "cover");
    test.use({ viewport: { width: cover.width, height: cover.height }, isMobile: true, hasTouch: true });

    test("a new transaction is the first card, and a pending card is marked cleared with one tap", async ({ page }) => {
      await open(page);
      await page.getByRole("button", { name: "add row" }).tap();
      const dialog = page.getByRole("dialog", { name: "Add transaction" });
      await dialog.getByRole("textbox", { name: "Amount" }).fill("-12.34");
      await dialog.getByRole("combobox", { name: "Envelope" }).tap();
      await page.getByRole("option", { name: /^Dining Out/ }).tap();
      await dialog.getByRole("combobox", { name: "Account" }).tap();
      await page.getByRole("option", { name: "Chequing", exact: true }).tap();
      await dialog.getByRole("textbox", { name: "Memo" }).fill("Top row");
      await dialog.getByRole("switch", { name: "Pending" }).check();
      const saved = waitForApi(page, "POST", "transaction");
      await dialog.getByRole("button", { name: "Save" }).tap();
      const { insertId: transactionID } = await (await saved).json();
      await expect(topRow(page, transactionID)).toContainText("Top row");
      await expect(page.getByText("Just added · 1")).toBeVisible();
      // Not in the pending line until it leaves Just added
      await expect(pendingLine(page)).toContainText("1 pending");
      await page.getByRole("button", { name: "Done with just added" }).tap();
      await expect(pendingLine(page)).toContainText("2 pending");

      await pendingLine(page).tap();
      await expect(topRows(page)).toHaveCount(2);
      const cleared = waitForApi(page, "PATCH", "transaction");
      await topRow(page, transactionID).getByRole("button", { name: "Mark cleared" }).tap();
      await cleared;
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(topRows(page)).toHaveCount(1);
      await expect(tableRow(page, transactionID)).not.toContainText("Pending");
    });
  });
});

// Suggested transactions (suggestions.js): the seed's repeating ones are the
// rent on the 1st and a paycheque every second Friday
test.describe("suggested transactions", { tag: ["@transactions", "@settings"] }, () => {
  const topRows = (page) => page.locator(".MuiDataGrid-pinnedRows--top [role=row]");
  const suggested = (page, text) => topRows(page).filter({ hasText: text });
  const line = (page) => page.getByRole("button", { name: /suggested · next|upcoming ·/ });
  const intro = (page) => page.getByText("These come back regularly");
  const stored = async (page) => (await page.request.get("/api/transaction")).json();
  const refusals = async (page) => (await (await page.request.get("/api/suggestion")).json()).refusals;
  const lookAhead = (page, daysAhead) => page.request.patch("/api/suggestion", { data: { daysAhead } });
  const open = async (page) => {
    await page.goto("/transactions");
    await expect(page.getByRole("button", { name: "add row" })).toBeVisible();
  };
  // Past the first visit's explanation, with the line folded
  const openKnown = async (page) => {
    await page.addInitScript(() => {
      if (location.protocol !== "about:") localStorage.setItem("suggestions:introduced", "1");
    });
    await open(page);
  };
  let before;
  test.beforeEach(async ({ page }) => {
    before = await stored(page);
    await lookAhead(page, 14);
  });
  test.afterEach(async ({ page }) => {
    await page.goto("about:blank");
    await lookAhead(page, 0);
    for (const { suggestionKey, suggestionDate } of await refusals(page))
      await page.request.delete("/api/suggestion/refusal", { data: { suggestionKey, suggestionDate } });
    const known = new Set(before.map((row) => row.transactionID));
    for (const { transactionID } of await stored(page))
      if (!known.has(transactionID)) await page.request.delete("/api/transaction", { data: { id: transactionID } });
  });
  const added = async (page) => {
    const known = new Set(before.map((row) => row.transactionID));
    return (await stored(page)).filter((row) => !known.has(row.transactionID));
  };

  test("the first ones open their line and say what they are, once", async ({ page }) => {
    await open(page);
    await expect(line(page)).toHaveText("✨ 2 suggested · next Dec 23");
    await expect(line(page)).toHaveAttribute("aria-expanded", "true");
    await expect(intro(page)).toBeVisible();
    await expect(topRows(page)).toHaveCount(2);
    await expect(topRows(page).first()).toContainText("$2,100.00");
    await expect(suggested(page, "rent")).toContainText("Every month · January rent");
    await expect(suggested(page, "rent")).toContainText("-$1,200.00");
    await page.getByRole("button", { name: "Got it" }).click();
    await expect(intro(page)).toHaveCount(0);
    await expect(topRows(page)).toHaveCount(2);

    await page.reload();
    await expect(line(page)).toHaveAttribute("aria-expanded", "false");
    await expect(topRows(page)).toHaveCount(0);
    await line(page).click();
    await expect(topRows(page)).toHaveCount(2);
    await expect(intro(page)).toHaveCount(0);
  });

  test("the calendar covers, adds and leaves out the same ones", { tag: "@calendar" }, async ({ page }) => {
    const bill = (name) =>
      page.getByRole("region", { name: "Next 30 days" }).getByRole("listitem").filter({ hasText: name });
    await page.goto("/bills");
    const rent = bill("January rent");
    await expect(rent).toContainText(/ short in Rent/);

    const moved = waitForApi(page, "POST", "envelope-transfer");
    await rent.getByRole("button", { name: /^Cover .* in Rent$/ }).click();
    const dialog = page.getByRole("dialog", { name: "Move money" });
    await dialog.getByRole("button", { name: "Save" }).click();
    await moved;
    await expect(rent).toContainText("Ready in Rent");
    await undoRedo(page, "Undo", "DELETE", "envelope-transfer");
    await expect(rent).toContainText(/ short in Rent/);

    // Its envelope counts it right away, and it is still as short
    const saved = waitForApi(page, "POST", "transaction");
    await rent.getByRole("button", { name: "Add January rent" }).dblclick();
    await saved;
    await expect(rent.getByRole("button", { name: "Add January rent" })).toHaveCount(0);
    await expect(rent).toContainText(/ short in Rent/);
    expect(await added(page)).toMatchObject([{ transactionDate: "2023-01-01", transactionAmt: -1200, transactionPending: 1 }]);
    await undoRedo(page, "Undo", "DELETE");
    await expect(rent.getByRole("button", { name: "Add January rent" })).toBeVisible();
    expect(await added(page)).toEqual([]);

    await rent.getByRole("button", { name: "Leave out January rent" }).click();
    await expect(rent).toHaveCount(0);
    expect(await refusals(page)).toMatchObject([{ suggestionDate: "2023-01-01" }]);
    await page.getByRole("alert").getByRole("button", { name: "Undo" }).click();
    await expect(rent).toBeVisible();
  });

  test("✓ adds one as pending on its date, and undo makes it a suggestion again", async ({ page }) => {
    await openKnown(page);
    await line(page).click();
    const saved = waitForApi(page, "POST", "transaction");
    // A double click is still one transaction
    await suggested(page, "rent").getByRole("button", { name: "Add it" }).dblclick();
    await saved;
    await expect(page.getByRole("alert")).toHaveText(/^Saved\. Rent (has|is) /);
    await expect(line(page)).toHaveText("1 upcoming · -$1,200.00 · next Jan 1, 2023");
    await expect(topRows(page)).toHaveCount(2);
    await expect(topRows(page).last()).toHaveClass(/tint-warning/);
    await expect(topRows(page).last()).toContainText("January rent");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await added(page)).toMatchObject([
      {
        transactionDate: "2023-01-01",
        transactionAmt: -1200,
        categoryID: 3,
        accountID: 1,
        vendorID: null,
        transactionMemo: "January rent",
        transactionPending: 1,
      },
    ]);

    await undoRedo(page, "Undo", "DELETE");
    await expect(line(page)).toHaveText("✨ 2 suggested · next Dec 23");
    await expect(suggested(page, "Every month")).toHaveCount(1);
    expect(await added(page)).toEqual([]);
  });

  test("a double-click opens it filled in, to change it first", async ({ page }) => {
    await openKnown(page);
    await line(page).click();
    await suggested(page, "rent").locator('[data-field="transactionAmt"]').dblclick();
    const dialog = page.getByRole("dialog", { name: "Add transaction" });
    await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("1200");
    await expect(dialog.getByRole("combobox", { name: "Envelope" })).toHaveValue("Rent");
    await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveValue("Chequing");
    await expect(dialog.getByRole("textbox", { name: "Memo" })).toHaveValue("January rent");
    await expect(dialog.getByRole("switch", { name: "Pending" })).toBeChecked();
    await expect(dialog.getByText("Counted in the envelope from now, not from that day")).toBeVisible();
    await dialog.getByRole("textbox", { name: "Amount" }).fill("1250");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(line(page)).toHaveText("1 upcoming · -$1,250.00 · next Jan 1, 2023");
    await line(page).click();
    await expect(line(page)).toHaveText("1 upcoming · -$1,250.00 · next Jan 1, 2023 · ✨ 1 suggested");
    await expect(page.getByText("Just added")).toHaveCount(0);
    expect(await added(page)).toMatchObject([
      { transactionDate: "2023-01-01", transactionAmt: -1250, transactionMemo: "January rent", transactionPending: 1 },
    ]);
  });

  test("✕ leaves one out, for this date or for good, and Settings brings it back", async ({ page }) => {
    await openKnown(page);
    await line(page).click();
    const refuse = async () => {
      const saved = waitForApi(page, "POST", "suggestion/refusal");
      await suggested(page, "rent").getByRole("button", { name: "Not this one" }).click();
      await saved;
      await expect(line(page)).toHaveText("✨ 1 suggested · next Dec 23");
      await expect(page.getByRole("alert")).toContainText("Left out January rent on Jan 1, 2023.");
    };
    await refuse();
    await page.getByRole("alert").getByRole("button", { name: "Undo" }).click();
    await expect(suggested(page, "rent")).toHaveCount(1);
    expect(await refusals(page)).toEqual([]);

    await refuse();
    await page.getByRole("button", { name: "Never suggest this" }).click();
    await expect(page.getByRole("alert")).toContainText("January rent won't be suggested again.");
    await page.reload();
    await expect(line(page)).toHaveText("✨ 1 suggested · next Dec 23");
    expect(await added(page)).toEqual([]);

    await page.goto("/settings/display");
    const removed = waitForApi(page, "DELETE", "suggestion/refusal");
    await page.getByRole("button", { name: "Suggest January rent again" }).click();
    await removed;
    await expect(page.getByRole("list", { name: "Never suggested" })).toHaveCount(0);
  });

  test("Settings says how far ahead, or turns them off", async ({ page }) => {
    await openKnown(page);
    await expect(line(page)).toContainText("2 suggested");
    await page.goto("/settings/display");
    const choose = async (to) => {
      const saved = waitForApi(page, "PATCH", "suggestion");
      await page.getByRole("combobox", { name: "Suggest what comes back regularly" }).click();
      await page.getByRole("option", { name: to }).click();
      await saved;
      await expect(page.getByRole("combobox", { name: "Suggest what comes back regularly" })).toHaveText(to);
    };
    await expect(page.getByRole("combobox", { name: "Suggest what comes back regularly" })).toHaveText("2 weeks ahead");
    await choose("1 month ahead");
    await open(page);
    // The internet on Jan 5 too
    await expect(line(page)).toHaveText("✨ 3 suggested · next Dec 23");
    await page.goto("/settings/display");
    await choose("Off");
    await open(page);
    await expect(line(page)).toHaveCount(0);
  });

  test("one isn't a transaction: not in a search, an export or a bulk delete, and not edited in place", async ({ page }) => {
    await openKnown(page);
    await line(page).click();
    await expect(suggested(page, "rent")).toHaveCount(1);
    await expect(suggested(page, "rent").getByRole("checkbox")).toHaveCount(0);
    await suggested(page, "rent").locator('[data-field="transactionMemo"]').click();
    await page.keyboard.press("Enter");
    await expect(page.locator(".MuiDataGrid-row--editing")).toHaveCount(0);

    const downloadEvent = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const file = fs.readFileSync(await (await downloadEvent).path(), "utf8");
    expect(file).toContain("December rent");
    expect(file).not.toContain("January rent");
    expect(file.trim().split("\n")).toHaveLength(before.length + 1);

    await page.getByRole("textbox", { name: "Search transactions" }).fill("rent");
    await expect(page.getByText(/of 4$/)).toBeVisible();
    await expect(line(page)).toHaveCount(0);
    await expect(page.getByText("January rent")).toHaveCount(0);
  });

  // On the Transactions page, whose upcoming line follows, and undone like the
  // user's own
  test("the assistant adds all but one, skips one for good and brings it back", { tag: "@assistant" }, async ({ page }) => {
    await openKnown(page);
    await expect(line(page)).toHaveText("✨ 2 suggested · next Dec 23");
    await page.getByRole("button", { name: "Open assistant" }).click();
    const chat = page.getByRole("complementary", { name: "Assistant" });
    const askAndApprove = async (text, title) => {
      await chat.getByRole("textbox").fill(text);
      await chat.getByRole("textbox").press("Enter");
      await expect(chat.getByText(title)).toBeVisible();
      await chat.getByRole("button", { name: "Approve" }).click();
      await expect(chat.getByRole("button", { name: "Approve" })).toHaveCount(0);
    };

    await askAndApprove("add suggested except paycheque", /^Add the suggested transactions except paycheque/);
    await expect(line(page)).toHaveText("1 upcoming · -$1,200.00 · next Jan 1, 2023 · ✨ 1 suggested");
    expect(await added(page)).toMatchObject([
      { transactionDate: "2023-01-01", transactionAmt: -1200, categoryID: 3, transactionMemo: "January rent", transactionPending: 1 },
    ]);
    await undoRedo(page, "Undo", "DELETE");
    await expect(line(page)).toHaveText("✨ 2 suggested · next Dec 23");

    await askAndApprove("skip suggested paycheque", /^Leave out paycheque/);
    await expect(line(page)).toHaveText("✨ 1 suggested · next Jan 1, 2023");
    await askAndApprove("never suggest january", /^Leave out january/);
    await expect(line(page)).toHaveCount(0);
    expect(await refusals(page)).toMatchObject([
      { suggestionName: "January rent", suggestionDate: null },
      { suggestionName: "Paycheque", suggestionDate: "2022-12-23" },
    ]);
    await askAndApprove("suggest january again", /^Suggest january again/);
    await expect(line(page)).toHaveText("✨ 1 suggested · next Jan 1, 2023");
    expect(await added(page)).toEqual([]);
  });

  test.describe("on a phone", () => {
    const { DEVICES } = require("../support/devices.cjs");
    const cover = DEVICES.find((device) => device.name === "cover");
    test.use({ viewport: { width: cover.width, height: cover.height }, isMobile: true, hasTouch: true });

    test("a card has ✓ and ✕, and a tap opens it filled in", async ({ page }) => {
      await open(page);
      await expect(intro(page)).toContainText("Tap one to change it first.");
      await page.getByRole("button", { name: "Got it" }).tap();
      const rent = suggested(page, "January rent");
      await expect(rent).toContainText("✨ Every month");
      await rent.getByText("January rent").tap();
      const dialog = page.getByRole("dialog", { name: "Add transaction" });
      await expect(dialog.getByRole("textbox", { name: "Amount" })).toHaveValue("1200");
      await dialog.getByRole("button", { name: "Cancel" }).tap();
      await expect(dialog).toBeHidden();

      const saved = waitForApi(page, "POST", "transaction");
      await rent.getByRole("button", { name: "Add it" }).tap();
      await saved;
      await expect(line(page)).toContainText("1 upcoming · -$1,200.00");
      await expect(suggested(page, "January rent")).toContainText("Pending");
      await suggested(page, "Every 2 weeks").getByRole("button", { name: "Not this one" }).tap();
      await expect(line(page)).toHaveText("1 upcoming · -$1,200.00 · next Jan 1, 2023");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      expect(await added(page)).toHaveLength(1);
    });
  });
});

// The form asks what happened instead of for a sign (TransactionEditDialog.jsx)
test.describe("adding a transaction by what happened", { tag: ["@transactions", "@dashboard"] }, () => {
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  const stored = async (page) => (await page.request.get("/api/transaction")).json();
  const openAdd = async (page) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Add transaction" }).click();
    const dialog = page.getByRole("dialog", { name: "Add transaction" });
    await expect(dialog).toBeVisible();
    return dialog;
  };
  const added = async (page, before) => {
    const known = new Set(before.map((row) => row.transactionID));
    return (await stored(page)).filter((row) => !known.has(row.transactionID));
  };

  test.describe("on a phone", () => {
    test.use({ viewport: { width: cover.width, height: cover.height }, isMobile: true, hasTouch: true });

    test("a purchase from the Dashboard: the vendor brings its envelope, and the account is the last one", async ({ page }) => {
      const before = await stored(page);
      const dialog = await openAdd(page);
      await expect(dialog.getByRole("textbox", { name: "Amount" })).toBeFocused();
      await dialog.getByRole("textbox", { name: "Amount" }).fill("45");
      await chooseOption(page, dialog, "Vendor", "FreshMart");
      await expect(dialog.getByRole("combobox", { name: "Envelope" })).toHaveValue("Groceries");
      await expect(dialog.getByText(/left · Usual for FreshMart$/)).toBeVisible();
      await expect(dialog.getByRole("combobox", { name: "Account" })).toHaveValue("Chequing");
      await dialog.getByRole("button", { name: "Save" }).tap();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole("alert")).toHaveText(/^Saved\. Groceries has \$[\d.,]+ left\.$/);
      expect(await added(page, before)).toMatchObject([
        { transactionAmt: -45, categoryID: 5, accountID: 1, vendorID: 1, transactionDate: "2022-12-20" },
      ]);
      await undoRedo(page, "Undo", "DELETE");
      expect(await stored(page)).toEqual(before);
    });
  });

  test("money received goes to Available to Budget unless another envelope is picked", async ({ page }) => {
    const before = await stored(page);
    const dialog = await openAdd(page);
    await dialog.getByRole("button", { name: "Received" }).click();
    await dialog.getByRole("textbox", { name: "Amount" }).fill("100");
    await expect(dialog.getByRole("combobox", { name: "Envelope" })).toHaveValue("Available to Budget");
    await dialog.getByRole("textbox", { name: "Memo" }).fill("Birthday money");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    // Asks to fill the envelopes unless they are full already
    const notNow = page.getByRole("button", { name: "Not now" });
    await notNow.click({ timeout: 2000 }).catch(() => {});
    expect(await added(page, before)).toMatchObject([
      { transactionAmt: 100, categoryID: 1, transactionMemo: "Birthday money" },
    ]);
    await undoRedo(page, "Undo", "DELETE");
    expect(await stored(page)).toEqual(before);
  });

  // Earlier tests may have filled every envelope: a bigger budget needs more
  const setGroceriesBudget = (page, categoryBudget) =>
    page.request.patch("/api/category", { data: { categoryID: 5, categoryBudget } });

  test("a paycheque asks to fill the envelopes, and filling them is one step to undo", async ({ page }) => {
    await setGroceriesBudget(page, 2000);
    const before = await stored(page);
    const transfers = async () => getJson(page, "envelope-transfer");
    const transfersBefore = await transfers();
    const dialog = await openAdd(page);
    await dialog.getByRole("button", { name: "Received" }).click();
    await dialog.getByRole("textbox", { name: "Amount" }).fill("2100");
    await dialog.getByRole("button", { name: "Save" }).click();
    const fill = page.getByRole("dialog", { name: "You got paid" });
    await expect(fill).toContainText("$2,100.00 received");
    await expect(fill.getByRole("list", { name: "Envelopes" }).getByRole("listitem").filter({ hasText: "Groceries" })).toContainText(/\$[\d,]+\.\d\d/);
    const count = await fill.getByRole("list", { name: "Envelopes" }).getByRole("listitem").count();
    const [after] = (await fill.getByRole("listitem").filter({ hasText: "Available to Budget after" }).textContent()).match(/\$.*/);

    await fill.getByRole("button", { name: "Fill them" }).click();
    await expect(fill).toBeHidden();
    await expect(page.getByRole("alert")).toHaveText(
      `${count} ${count === 1 ? "envelope" : "envelopes"} filled. Available to Budget has ${after} left.`,
    );
    expect(await transfers()).toHaveLength(transfersBefore.length + count);

    await undoRedo(page, "Undo", "DELETE", "envelope-transfer");
    await expect.poll(async () => (await transfers()).length).toBe(transfersBefore.length);
    await undoRedo(page, "Undo", "DELETE");
    expect(await stored(page)).toEqual(before);
    await setGroceriesBudget(page, 450);
  });

  test("a paycheque typed in the table asks too, and a gift or one from an earlier month doesn't", async ({ page }) => {
    await setGroceriesBudget(page, 2000);
    const before = await stored(page);
    await page.goto("/transactions");
    const fill = page.getByRole("dialog", { name: "You got paid" });
    const addRow = async (amount) => {
      await page.getByRole("button", { name: "add row" }).click();
      const editing = page.locator(".MuiDataGrid-row--editing");
      await editing.getByRole("textbox", { name: "Amount" }).fill(amount);
      await chooseOption(page, editing, "Envelope", "Available to Budget");
      await chooseOption(page, editing, "Account", "Chequing");
      const created = waitForApi(page, "POST", "transaction");
      await page.keyboard.press("Enter");
      await created;
    };
    // The seed's pay is 2100
    await addRow("+50");
    await page.waitForTimeout(500);
    await expect(fill).toHaveCount(0);
    await addRow("+1100");
    await expect(fill).toContainText("$1,100.00 received");
    await fill.getByRole("button", { name: "Not now" }).click();
    await expect(fill).toBeHidden();
    for (const row of await added(page, before)) await page.request.delete("/api/transaction", { data: { id: row.transactionID } });

    await page.goto("/");
    const dialog = await openAdd(page);
    await dialog.getByRole("button", { name: "Received" }).click();
    await dialog.getByRole("textbox", { name: "Amount" }).fill("2100");
    await dialog.getByRole("button", { name: /Choose date/ }).click();
    await page.getByRole("button", { name: "Previous month" }).last().click();
    await page.getByRole("gridcell", { name: "25", exact: true }).first().click();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("alert")).toContainText("Saved.");
    await page.waitForTimeout(500);
    await expect(fill).toHaveCount(0);
    for (const row of await added(page, before)) await page.request.delete("/api/transaction", { data: { id: row.transactionID } });
    await setGroceriesBudget(page, 450);
  });

  test("an import with paycheques asks once, and Not now leaves its own message", async ({ page }) => {
    await setGroceriesBudget(page, 2000);
    const { insertId: accountID } = await (
      await page.request.post("/api/account", { data: { accountName: "Payday Import", accountHidden: 0, startingBalance: 100, startingDate: "2022-12-01" } })
    ).json();
    await page.goto("/transactions");
    await page.getByLabel("CSV file to import").setInputFiles({
      name: "pay.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("12/16/2022,PAYROLL,2100.00\n12/15/2022,INTEREST,3.00\n12/02/2022,PAYROLL,2050.00"),
    });
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Payday Import" }).click();
    await dialog.getByRole("button", { name: "Add 3 transactions" }).click();
    const fill = page.getByRole("dialog", { name: "You got paid" });
    // The interest isn't pay
    await expect(fill).toContainText("The file you just added has 2 paycheques, $4,150.00 in all.");
    await fill.getByRole("button", { name: "Not now" }).click();
    await expect(fill).toBeHidden();
    await expect(page.getByRole("alert")).toContainText("3 transactions added to Payday Import");
    const undone = waitForApi(page, "DELETE", "transaction/import");
    await page.getByRole("alert").getByRole("button", { name: "Undo" }).click();
    await undone;
    await page.request.delete("/api/account", { data: { id: accountID } });
    await setGroceriesBudget(page, 450);
  });

  const setPay = (page, pay) =>
    page.request.patch("/api/category", { data: { categoryID: 1, ...pay } });
  const savedPay = async (page) => (await getJson(page, "category")).find((row) => row.categoryID === 1);
  const seededPay = { categoryBudget: 2100, timeOpID: 3, payDate: null, payBonus: false, payDateAsked: true };
  const receive = async (page, amount, date) => {
    const dialog = await openAdd(page);
    await dialog.getByRole("button", { name: "Received" }).click();
    await dialog.getByRole("textbox", { name: "Amount" }).fill(amount);
    if (date) {
      await dialog.getByRole("button", { name: /Choose date/ }).click();
      await page.getByRole("gridcell", { name: date, exact: true }).first().click();
    }
    await dialog.getByRole("button", { name: "Save" }).click();
  };

  test("a paycheque asks once if it is the regular payday, after the envelopes", async ({ page }) => {
    await setGroceriesBudget(page, 2000);
    await setPay(page, { payDateAsked: false });
    const before = await stored(page);
    const fill = page.getByRole("dialog", { name: "You got paid" });
    const question = page.getByRole("dialog", { name: "Is this your regular payday?" });

    await receive(page, "2100");
    await fill.getByRole("button", { name: "Not now" }).click();
    await expect(question).toContainText("received Tuesday, December 20");
    await expect(question.getByRole("list", { name: "Your paydays" })).toHaveText(
      "You are paidBi-WeeklyNext paydayTuesday, January 3Next month with threeJanuary",
    );
    // The choice starts as the budget has it
    await expect(question.getByRole("radio", { name: "Count it in my budget Plan on the average: $4,550.00 a month, as now" })).toBeChecked();
    await question.getByRole("radio", { name: "The third is a bonus Plan on two: $4,200.00 a month" }).check();
    await question.getByRole("button", { name: "Yes, keep track" }).click();
    await expect(question).toBeHidden();
    await expect(page.getByRole("alert")).toHaveText("Your paydays are on Budget Config.");
    expect(await savedPay(page)).toMatchObject({ payDate: "2022-12-20", payBonus: 1 });
    await undoRedo(page, "Undo", "PATCH", "category");
    expect(await savedPay(page)).toMatchObject({ payDate: null, payBonus: 0 });

    // "Not now", here the phone's back button, is for good
    await receive(page, "2100");
    await fill.getByRole("button", { name: "Not now" }).click();
    await expect(question).toBeVisible();
    const saved = waitForApi(page, "PATCH", "category");
    await page.goBack();
    await saved;
    await expect(question).toBeHidden();
    await receive(page, "2100");
    await fill.getByRole("button", { name: "Not now" }).click();
    await expect(fill).toBeHidden();
    await page.waitForTimeout(500);
    await expect(question).toHaveCount(0);

    for (const row of await added(page, before)) await page.request.delete("/api/transaction", { data: { id: row.transactionID } });
    await setPay(page, seededPay);
    await setGroceriesBudget(page, 450);
  });

  test("a third paycheque says what is free and gives it a job, one step to undo", async ({ page }) => {
    // Paid on the 2nd, 16th and 30th, with every envelope full
    await setPay(page, { payDate: "2022-12-02" });
    const today = { date: "2022-12-20" };
    const filled = [];
    for (;;) {
      const made = await (await page.request.post("/api/envelope-transfer/autoTransfer", { data: today })).json();
      if (made.length === 0) break;
      filled.push(...made);
    }
    const before = await stored(page);
    const transfers = async () => getJson(page, "envelope-transfer");
    const transfersBefore = await transfers();

    await receive(page, "2100", "30");
    const extra = page.getByRole("dialog", { name: "A third paycheque in December" });
    await expect(extra).toContainText("December’s envelopes are already full, so this one is extra.");
    await extra.getByRole("button", { name: "Move" }).click();
    await expect(extra.getByRole("alert")).toHaveText("Enter an amount above zero for at least one envelope.");
    await extra.getByRole("spinbutton", { name: "Amount for Groceries" }).fill("200");
    await extra.getByRole("spinbutton", { name: "Amount for Rent" }).fill("100.50");
    await extra.getByRole("button", { name: "Move $300.50" }).click();
    await expect(extra).toBeHidden();
    await expect(page.getByRole("alert")).toHaveText(/^Moved to 2 envelopes\. Available to Budget has \$[\d.,]+ (left|over)\.$/);
    const known = new Set(transfersBefore.map((row) => row.catTranID));
    const made = (await transfers()).filter((row) => !known.has(row.catTranID));
    expect(made).toHaveLength(2);
    for (const row of made)
      expect(row).toMatchObject({ fromCategoryID: 1, catTranExtra: 1, catTranMemo: "Extra paycheque", catTranDate: "2022-12-20" });

    await undoRedo(page, "Undo", "DELETE", "envelope-transfer");
    await expect.poll(async () => (await transfers()).length).toBe(transfersBefore.length);
    await undoRedo(page, "Undo", "DELETE");
    expect(await stored(page)).toEqual(before);
    if (filled.length > 0)
      await page.request.delete("/api/envelope-transfer", { data: { ids: filled.map((row) => row.catTranID) } });
    await setPay(page, seededPay);
  });

  test("a move between accounts saves both halves, changes no envelope and is one step to undo", async ({ page }) => {
    const before = await stored(page);
    const dialog = await openAdd(page);
    await dialog.getByRole("button", { name: "Between accounts" }).click();
    await expect(dialog.getByRole("combobox", { name: "Envelope" })).toHaveCount(0);
    await dialog.getByRole("textbox", { name: "Amount" }).fill("60");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("Pick an account")).toBeVisible();
    await chooseOption(page, dialog, "To", "Chequing");
    await expect(dialog.getByText("Pick a different account")).toBeVisible();
    await chooseOption(page, dialog, "To", "Cash");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("alert")).toHaveText("Saved. $60.00 moved from Chequing to Cash.");
    const rows = (await added(page, before)).sort((a, b) => a.transactionAmt - b.transactionAmt);
    expect(rows).toMatchObject([
      { transactionAmt: -60, accountID: 1, categoryID: 2 },
      { transactionAmt: 60, accountID: 3, categoryID: 2 },
    ]);
    await undoRedo(page, "Undo", "DELETE");
    await expect.poll(async () => (await stored(page)).length).toBe(before.length);
  });

  test("in the table, a new row's plain amount is spent and a plus is money in", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByRole("button", { name: "add row" }).click();
    const editing = page.locator(".MuiDataGrid-row--editing");
    const amount = editing.getByRole("textbox", { name: "Amount" });
    await amount.fill("45");
    await expect(page.getByRole("tooltip")).toHaveText("-$45.00 spent. Type + for money in");
    await editing.locator('[data-field="transactionMemo"]').getByRole("textbox").click();
    await expect(amount).toHaveValue("-45");
    await amount.fill("+45");
    await expect(page.getByRole("tooltip")).toHaveText("$45.00 received");
    await editing.locator('[data-field="transactionMemo"]').getByRole("textbox").click();
    // Left twice, it stays what it was
    await amount.click();
    await editing.locator('[data-field="transactionMemo"]').getByRole("textbox").click();
    await expect(amount).toHaveValue("+45");
    await page.keyboard.press("Escape");
    await expect(editing).toHaveCount(0);
  });
});

// Loans (docs/code/loans.md): set up from Settings > Accounts on a liability
// that is there or on a new one, worked out from the latest entry, checked, and
// taken back. Each test leaves the data as it found it.
test.describe("loans", { tag: ["@loans", "@net-worth", "@settings"] }, () => {
  const today = TEST_NOW.slice(0, 10);
  const { DEVICES } = require("../support/devices.cjs");
  const cover = DEVICES.find((device) => device.name === "cover");
  const loansList = (page) => page.getByRole("region", { name: "Loans" });
  const loanRow = (page, id) => page.locator(`[role="row"][data-id="loan-${id}"]`);
  const entriesOf = async (page, id) => (await getJson(page, "networth")).filter((entry) => entry.netWorthCatID === id);
  const terms = { loanKind: "other", loanRate: 6, loanPayment: 500, loanFrequency: 12, loanPayday: "2022-11-01" };
  const send = async (page, method, path, data) => {
    const response = await page.request.fetch(`/api/${path}`, { method, data });
    expect(response.ok(), `${method} ${path}`).toBe(true);
    return response.json();
  };
  const fillTerms = async (page, dialog, { kind, owed, rate, payment }) => {
    await dialog.getByRole("combobox", { name: "Kind of loan" }).click();
    await page.getByRole("option", { name: kind }).click();
    await dialog.getByRole("textbox", { name: "Owed", exact: true }).fill(owed);
    await dialog.getByRole("textbox", { name: "Interest rate" }).fill(rate);
    await dialog.getByRole("textbox", { name: "Payment", exact: true }).fill(payment);
  };

  test("choosing Loan in Accounts sets up a liability that is there, as one step to undo", async ({ page }) => {
    const { netWorthCatID } = (await getJson(page, "networth/category")).find((item) => item.netWorthCatName === "Mortgage");
    const before = await entriesOf(page, netWorthCatID);

    await page.goto("/settings/accounts");
    await page.getByRole("button", { name: "Add Account" }).click();
    const added = page.locator('[role="row"][data-id="new-0"]');
    await expect(added.getByRole("textbox").first()).toBeFocused();
    await page.keyboard.type("mortgage");
    await page.waitForTimeout(400);
    await pickType(page, added, "Loan");
    const dialog = page.getByRole("dialog", { name: "Set up a loan" });
    await expect(added).toHaveCount(0);
    // The liability of that name is taken to be it
    await expect(dialog.getByRole("combobox", { name: "On Net Worth already?" })).toContainText("Mortgage");

    // What is missing is said, and nothing is sent
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog.getByText("Enter what is owed")).toBeVisible();
    await fillTerms(page, dialog, { kind: "Fixed rate mortgage", owed: "317,000", rate: "4.79", payment: "1822.62" });
    await dialog.getByRole("group", { name: "Next payment" }).getByRole("spinbutton").first().click();
    await page.keyboard.type("01012023");
    await expect(dialog.getByRole("status")).toContainText("Paid off around");
    const created = waitForApi(page, "POST", "networth/loan");
    await dialog.getByRole("button", { name: "Save" }).click();
    await created;
    await expect(typeCell(loanRow(page, netWorthCatID))).toHaveText("Loan");
    expect(await getJson(page, "networth/loan")).toEqual([
      expect.objectContaining({ netWorthCatID, loanKind: "fixedMortgage", loanRate: 4.79, loanPayment: 1822.62, loanFrequency: 12, loanPayday: "2023-01-01" }),
    ]);
    expect(await entriesOf(page, netWorthCatID)).toHaveLength(before.length + 1);

    // On Net Worth: the list, and the entry it started from
    await page.getByRole("link", { name: "Net Worth" }).first().click();
    await expect(loansList(page)).toContainText("-$317,000.00");
    await expect(loansList(page)).toContainText("Checked today");
    await expect(row(page, "Tue, Dec 20, 2022 -\\$317,000\\.00 Mortgage Checked")).toBeVisible();

    // One step: the loan and its entry go and come back together
    await undoRedo(page, "Undo", "DELETE", "networth/loan");
    await expect(loansList(page)).toHaveCount(0);
    expect(await entriesOf(page, netWorthCatID)).toEqual(before);
    await undoRedo(page, "Redo", "POST", "networth/loan");
    await expect(loansList(page)).toContainText("-$317,000.00");
    await expect(row(page, "Tue, Dec 20, 2022 -\\$317,000\\.00 Mortgage Checked")).toBeVisible();
    await undoRedo(page, "Undo", "DELETE", "networth/loan");
    await expect(loansList(page)).toHaveCount(0);
    expect(await entriesOf(page, netWorthCatID)).toEqual(before);
  });

  test("a loan's balance goes down by itself, and is checked, edited and stopped", async ({ page }) => {
    // $10,000 at 6% on October 15: $9,550.00 on November 1, $9,097.75 on December 1
    const { netWorthCatID } = await send(page, "POST", "networth/loan", { ...terms, netWorthCatName: "UI Loan", owed: 10000, date: "2022-10-15" });
    const reportValues = async () =>
      (await getJson(page, "reports/networthReport?endDate=2022-12-20")).months.slice(-3).map((month) => month.values[`item-${netWorthCatID}`]);
    expect(await reportValues()).toEqual([-10000, -9550, -9097.75]);

    await openNetWorth(page);
    await expect(loansList(page)).toContainText("-$9,097.75");
    await loansList(page).getByRole("button", { name: /UI Loan/ }).click();
    const details = page.getByRole("dialog", { name: "UI Loan", exact: true });
    await expect(details).toContainText("$9,097.75");
    await expect(details).toContainText("Your $500.00 on Dec 1");
    await expect(details).toContainText("$452.25 off the loan");
    await expect(details).toContainText("$47.75 interest");
    await expect(details).toContainText("What if you paid $100 more a month?");
    await expect(details).toContainText("4 months sooner");
    await details.getByRole("slider").press("Home");
    await expect(details).toContainText("Move the slider");

    // The lender's number is an ordinary entry, and the app carries on from it
    await details.getByRole("button", { name: "Check the balance" }).click();
    const check = page.getByRole("dialog", { name: "Check UI Loan" });
    await check.getByRole("textbox", { name: "What does your lender say?" }).fill("9,090");
    await expect(check.getByRole("status")).toContainText("$7.75 less than the app worked out.");
    // A statement is compared with what the app has for its day, but one from
    // before the latest entry isn't taken
    const day = check.getByRole("group", { name: "On" }).getByRole("spinbutton").first();
    await day.click();
    await page.keyboard.type("15112022");
    await expect(check).toContainText("On Nov 15, the app says you owed $9,550.00.");
    await expect(check.getByRole("status")).toContainText("$460.00 less than the app worked out.");
    await day.click();
    await page.keyboard.type("01102022");
    await check.getByRole("button", { name: "Use this number" }).click();
    await expect(check.getByText("Pick Oct 15 or later")).toBeVisible();
    await day.click();
    await page.keyboard.type("20122022");
    await expect(check).toContainText("The app says you owe $9,097.75.");
    const checked = waitForApi(page, "POST", "networth");
    await check.getByRole("button", { name: "Use this number" }).click();
    await checked;
    await expect(details).toContainText("$9,090.00");
    await expect(details).toContainText("Checked today");
    expect((await entriesOf(page, netWorthCatID)).at(-1)).toMatchObject({ netWorthDate: today, netWorthAmt: -9090, netWorthMemo: "Checked" });

    // New terms, without touching the payment dates that were set up
    await details.getByRole("button", { name: "Edit loan" }).click();
    const edit = page.getByRole("dialog", { name: "Edit UI Loan" });
    await edit.getByRole("textbox", { name: "Interest rate" }).fill("5.5");
    const changed = waitForApi(page, "PATCH", "networth/loan");
    await edit.getByRole("button", { name: "Save" }).click();
    await changed;
    await expect(details).toContainText("at 5.5%");
    const saved = async () => (await getJson(page, "networth/loan")).find((loan) => loan.netWorthCatID === netWorthCatID);
    expect(await saved()).toMatchObject({ ...terms, loanRate: 5.5 });
    await details.getByRole("button", { name: "Close" }).click();
    await undoRedo(page, "Undo", "PATCH", "networth/loan");
    expect(await saved()).toMatchObject(terms);
    await undoRedo(page, "Undo", "DELETE", "networth");
    await expect(loansList(page)).toContainText("-$9,097.75");

    // It can't become an asset meanwhile; stopped, it keeps its latest entry
    await toolbarButton(page, "Settings").click();
    const items = page.getByRole("dialog", { name: "Net worth settings" });
    await expect(items.getByRole("group", { name: "UI Loan" }).getByRole("button", { name: "Asset" })).toBeDisabled();
    await items.getByRole("button", { name: "Edit loan: UI Loan" }).click();
    const stopped = waitForApi(page, "DELETE", "networth/loan");
    await page.getByRole("dialog", { name: "Edit UI Loan" }).getByRole("button", { name: "Stop working out its balance" }).click();
    await stopped;
    await expect(items.getByRole("button", { name: "Work out its balance: UI Loan" })).toBeVisible();
    expect(await reportValues()).toEqual([-10000, -10000, -10000]);
    await items.getByRole("button", { name: "Close" }).click();
    await expect(loansList(page)).toHaveCount(0);

    for (const { netWorthID } of await entriesOf(page, netWorthCatID)) await send(page, "DELETE", "networth", { id: netWorthID });
    await send(page, "DELETE", "networth/category", { id: netWorthCatID });
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: cover.width, height: cover.height }, isMobile: true, hasTouch: true });

    test("the Add dialog's Loan opens the set-up, for a new liability", async ({ page }) => {
      await page.goto("/settings/accounts");
      await page.getByRole("button", { name: "Add Account" }).tap();
      const add = page.getByRole("dialog", { name: "Add account" });
      await add.getByRole("textbox", { name: "Name" }).fill("Phone Car Loan");
      await add.getByRole("button", { name: /^Loan/ }).tap();
      const dialog = page.getByRole("dialog", { name: "Set up a loan" });
      await expect(add).toHaveCount(0);
      await dialog.getByRole("combobox", { name: "On Net Worth already?" }).tap();
      await page.getByRole("option", { name: "No, add it" }).tap();
      await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue("Phone Car Loan");
      await fillTerms(page, dialog, { kind: /^Car/, owed: "12000", rate: "7", payment: "400" });
      await dialog.getByRole("group", { name: "Next payment" }).getByRole("spinbutton").first().tap();
      await page.keyboard.type("01052023");
      // From a statement: the payment since is taken off
      await dialog.getByRole("group", { name: "On" }).getByRole("spinbutton").first().tap();
      await page.keyboard.type("30112022");
      const created = waitForApi(page, "POST", "networth/loan");
      await dialog.getByRole("button", { name: "Save" }).tap();
      const { netWorthCatID } = await (await created).json();
      await expect(dialog).toHaveCount(0);
      await expect(loanRow(page, netWorthCatID)).toContainText("Phone Car Loan");
      await expect(loanRow(page, netWorthCatID)).toContainText("Loan · 7%");
      expect(await entriesOf(page, netWorthCatID)).toMatchObject([{ netWorthDate: "2022-11-30", netWorthAmt: -12000 }]);
      const report = await getJson(page, "reports/networthReport?endDate=2022-12-20");
      expect(report.months.at(-1).values[`item-${netWorthCatID}`]).toBe(-11670);

      // Its card opens the loan's dialog, not the account's
      await loanRow(page, netWorthCatID).tap();
      await page.getByRole("dialog", { name: "Edit Phone Car Loan" }).getByRole("button", { name: "Cancel" }).tap();
      await undoRedo(page, "Undo", "DELETE", "networth/loan");
      await expect(loanRow(page, netWorthCatID)).toHaveCount(0);
      expect((await getJson(page, "networth/category")).some((item) => item.netWorthCatID === netWorthCatID)).toBe(false);
    });
  });
});
