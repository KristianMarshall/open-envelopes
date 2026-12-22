// Deleting your own account (Settings > Users;
// docs/features/account-deletion.md). The last test empties the database and
// closes registration, so this project runs after every other one. In order:
// each test starts from the household the previous one left.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { test, expect } = require("../support/test");
const { addVirtualAuthenticator, addSavedPasskey, savePasskey } = require("../support/passkey");
const {
  BACKEND_PORT,
  MYSQL_CONTAINER,
  MYSQL_PASSWORD,
  MYSQL_DATABASE,
  STATUS_DIR,
  STORAGE_STATE,
  TEST_NOW,
  TEST_SETUP_CODE,
  TEST_USER_EMAIL,
} = require("../support/config.cjs");

const API = `http://localhost:${BACKEND_PORT}/api`;
const SAM = "sam.leaves@example.com";

// The database is asked directly: after the deletion nobody can sign in
const sql = (statement) =>
  execFileSync("docker", ["exec", MYSQL_CONTAINER, "mariadb", "-uroot", `-p${MYSQL_PASSWORD}`, "-N", "-e", statement, MYSQL_DATABASE], {
    encoding: "utf8",
  }).trim();

const deleteButton = (page) => page.getByRole("button", { name: "Delete my account" });
const confirmButton = (page) => page.getByRole("dialog").getByRole("button", { name: "Confirm with passkey" });

// Someone joins by an invite link, in their own browser
async function join(page, browser, email) {
  const invite = await page.request.post(`${API}/users/invites`, { data: { userEmail: email } });
  const { token } = await invite.json();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const person = await context.newPage();
  await person.clock.setFixedTime(new Date(TEST_NOW));
  await addVirtualAuthenticator(person);
  await person.goto(`/link#${token}`);
  await person.getByRole("button", { name: "Create passkey" }).click();
  await expect(person.getByRole("heading", { name: "December 2022" })).toBeVisible();
  return { context, page: person };
}

test.describe("deleting your account", { tag: ["@settings", "@login"] }, () => {
  // 400: the household changed under the dialog; 401: the pages behind the
  // sign-in screen afterwards
  test.use({ allowedProblems: /HTTP 400|status of 400|401|EventSource failed/ });

  test("someone who shares the budget deletes only their account", async ({ page, browser }) => {
    test.slow();
    const transactions = sql("SELECT COUNT(*) FROM transaction");
    // Opened while the test user is alone, so the dialog says the budget goes
    const authenticator = await addSavedPasskey(page);
    await page.goto("/settings/users");
    await expect(page.getByText("deletes the whole budget too")).toBeVisible();
    const sam = await join(page, browser, SAM);
    try {
      const samID = sql(`SELECT userID FROM user WHERE userEmail = '${SAM}'`);
      sql(`INSERT INTO assistantMemory (userID, memoryShared, memoryKind, memoryText)
           VALUES (${samID}, 1, 'fact', 'shared note'), (${samID}, 0, 'fact', 'own note')`);

      // Someone joined meanwhile: refused, and the dialog now says what's true
      await deleteButton(page).click();
      await expect(page.getByRole("heading", { name: "Delete your account and the whole budget?" })).toBeVisible();
      await confirmButton(page).click();
      await expect(page.getByText("Someone joined or left your household just now")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
      await page.getByRole("button", { name: "Cancel" }).click();
      await savePasskey(authenticator);

      await sam.page.goto("/settings/users");
      await deleteButton(sam.page).click();
      await expect(sam.page.getByText("The budget stays, with the transactions you entered.")).toBeVisible();
      await confirmButton(sam.page).click();
      await expect(sam.page.getByRole("heading", { name: "Sign in to Envelope Budget" })).toBeVisible();
      expect((await sam.context.request.get(`${API}/user`)).status()).toBe(401);
    } finally {
      await sam.context.close();
    }

    expect(sql("SELECT userEmail FROM user")).toBe(TEST_USER_EMAIL);
    expect(sql("SELECT COUNT(*) FROM assistantMemory WHERE memoryText IN ('shared note', 'own note')")).toBe("0");
    expect(sql("SELECT COUNT(*) FROM transaction")).toBe(transactions);
    expect((await page.request.get(`${API}/user`)).ok()).toBe(true);
  });

  test("the store app, where passkeys don't work, opens the browser", async ({ browser }) => {
    const context = await browser.newContext({ storageState: STORAGE_STATE, userAgent: "Mozilla/5.0 OpenEnvelopesApp" });
    try {
      const page = await context.newPage();
      await page.goto("/settings/users");
      await expect(page.getByText("works only in your phone's browser")).toBeVisible();
      await expect(page.getByRole("link", { name: "Delete my account in your browser" })).toHaveAttribute(
        "href",
        "openenvelopes://passkeys",
      );
      await expect(deleteButton(page)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("another person's passkey doesn't confirm it", async ({ page, browser }) => {
    test.slow();
    await addSavedPasskey(page);
    const sam = await join(page, browser, SAM);
    try {
      // Sam's device answers with Sam's passkey a challenge made for the test user
      const options = await (await page.request.post(`${API}/user/delete/options`)).json();
      const [mine] = await (await page.request.get(`${API}/passkeys`)).json();
      expect(options.allowCredentials).toHaveLength(1);
      const samsPasskey = sql(`SELECT externalID FROM publicKeyCredential WHERE publicKeyCredentialID <> ${mine.passkeyID} ORDER BY publicKeyCredentialID DESC LIMIT 1`);
      const refused = await page.request.post(`${API}/user/delete/verify`, {
        data: { id: samsPasskey, deleteBudget: false },
      });
      expect(refused.status()).toBe(400);
      expect((await refused.json()).error).toContain("Passkey not recognised");
      expect(sql("SELECT COUNT(*) FROM user")).toBe("2");
    } finally {
      await sam.context.close();
    }
    const samID = sql(`SELECT userID FROM user WHERE userEmail = '${SAM}'`);
    expect((await page.request.delete(`${API}/users/${samID}`)).ok()).toBe(true);
  });

  test("the last person deletes the whole budget, and nobody can register until the setup code changes", async ({ page }) => {
    await addSavedPasskey(page);
    await page.goto("/settings/users");
    await deleteButton(page).click();
    await expect(page.getByText("The server's backups are deleted 30 days later.")).toBeVisible();
    await confirmButton(page).click();
    await expect(page.getByRole("heading", { name: "This budget was deleted" })).toBeVisible();

    // Every table is back to its starting rows
    const tables = sql(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'",
    ).split("\n");
    const left = Object.fromEntries(
      tables.map((table) => [table, Number(sql(`SELECT COUNT(*) FROM \`${table}\``))]).filter(([, rows]) => rows > 0),
    );
    // The page's own requests may start an empty session, but nobody is signed in
    delete left.sessions;
    delete left.migrations;
    delete left.schemaVersion;
    expect(left).toEqual({ appSettings: 1, catGroup: 2, category: 2, timeOptions: 6 });
    expect(sql("SELECT COUNT(*) FROM sessions WHERE data LIKE '%passport%'")).toBe("0");

    // The right setup code no longer opens registration, or a restore
    expect(await (await page.request.get(`${API}/register/open`)).json()).toEqual({
      open: false,
      needsCode: false,
      deleted: true,
    });
    const register = await page.request.post(`${API}/register/passkey/options`, {
      data: { email: "stranger@example.com", setupCode: TEST_SETUP_CODE },
    });
    expect(register.status()).toBe(401);
    expect((await register.json()).error).toContain("This budget was deleted");
    const restore = await page.request.post(`${API}/register/restore`, {
      headers: { "content-type": "application/octet-stream", "x-setup-code": TEST_SETUP_CODE },
      data: Buffer.from("x"),
    });
    expect(restore.status()).toBe(401);

    // The backup container is asked to put the backups away
    const { time } = JSON.parse(fs.readFileSync(path.join(STATUS_DIR, "deleted-budget.json"), "utf8"));
    expect(Number.isNaN(Date.parse(time))).toBe(false);
  });
});
