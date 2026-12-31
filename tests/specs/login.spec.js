// Passkey sign-in through the real UI, using Chromium's virtual authenticator
// with the test user's saved passkey. Starts logged out, so 401s are expected.
// The sign-in screen tries a passkey prompt by itself when it opens: see
// support/passkey.js for how the tests keep that deterministic.
const crypto = require("crypto");
const { test, expect } = require("../support/test");
const {
  SIGN_IN_HEADING,
  addVirtualAuthenticator,
  addSavedPasskey,
  savePasskey,
  hidePasskey,
  signIn,
  signInWithButton,
} = require("../support/passkey");
const { TEST_USER_EMAIL, STORAGE_STATE } = require("../support/config.cjs");

test.use({ allowedProblems: /401/ });

const dashboardHeading = (page) => page.getByRole("heading", { name: "December 2022" });
const signInHeading = (page) => page.getByRole("heading", { name: SIGN_IN_HEADING });

test("the sign-in screen signs in by itself with the device's passkey", { tag: "@login" }, async ({ page }) => {
  const authenticator = await addSavedPasskey(page);
  await signIn(page, () => page.goto("/"));
  await expect(dashboardHeading(page)).toBeVisible();
  await savePasskey(authenticator);
});

test("sign in with the button, log out and sign back in by email", { tag: "@login" }, async ({ page }) => {
  // No passkey yet, so the screen's own try fails and the screen stays
  const authenticator = await addVirtualAuthenticator(page);
  const streamRequests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/events") streamRequests.push(request);
  });
  await signInWithButton(page, authenticator, async () => {
    await page.goto("/");
    await expect(signInHeading(page)).toBeVisible();
    // The page has asked whether registration is open: no registration screen
    await expect(page.getByRole("heading", { name: "Set up Open Envelopes" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeFocused();
    await expect(page).toHaveScreenshot("sign-in.png");
    // No event stream while signed out
    expect(streamRequests).toHaveLength(0);
  });
  await expect(dashboardHeading(page)).toBeVisible();
  await expect.poll(() => streamRequests.length).toBe(1);

  // Logging out opens the screen again; with the passkey hidden it stays
  await hidePasskey(authenticator);
  await signInWithButton(
    page,
    authenticator,
    async () => {
      await page.getByRole("button", { name: "account of current user" }).click();
      await page.getByRole("menuitem", { name: "Logout" }).click();
      await expect(signInHeading(page)).toBeVisible();
      // The last name that signed in here is filled in
      await expect(page.getByLabel("Email or username")).toHaveValue(TEST_USER_EMAIL);
    },
    { email: TEST_USER_EMAIL },
  );
  await expect(dashboardHeading(page)).toBeVisible();
  // Signing back in opens a fresh stream for the new session
  await expect.poll(() => streamRequests.length).toBe(2);
  await savePasskey(authenticator);

  // The session survives a reload
  await page.reload();
  await expect(dashboardHeading(page)).toBeVisible();
  await expect(signInHeading(page)).toHaveCount(0);
});

test("an expired session opens the sign-in dialog, closes the stream and signing in restores the page", { tag: "@login" }, async ({
  page,
  browser,
}) => {
  const authenticator = await addSavedPasskey(page);
  const streams = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/events") streams.push(request);
  });
  const loaderRequests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/category/balance") loaderRequests.push(request);
  });

  await signIn(page, () => page.goto("/"));
  await expect(dashboardHeading(page)).toBeVisible();
  await expect.poll(() => streams.length).toBe(1);

  // Expire the session: the browser no longer has its cookie. The page still
  // shows the data it loaded, until the next API call fails with a 401. The
  // passkey is hidden so the dialog's own try can't sign straight back in.
  await hidePasskey(authenticator);
  await page.context().clearCookies();
  await signInWithButton(page, authenticator, async () => {
    await page.getByRole("link", { name: "Transactions" }).first().click();
    await expect(signInHeading(page)).toBeVisible();
    // No error page behind the dialog
    await expect(page.getByRole("heading", { name: "Oops!" })).toHaveCount(0);
    // The stream was closed: no new one while signed out
    await page.waitForTimeout(500);
    expect(streams).toHaveLength(1);
  });

  // Signing in again keeps the user on the page they were on, with a new stream
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(page.getByRole("heading", { name: "Oops!" })).toHaveCount(0);
  await expect(page.getByRole("grid")).toBeVisible();
  await expect.poll(() => streams.length).toBe(2);
  await savePasskey(authenticator);

  // Live updates work again: another session's (unchanged) vendor save sends
  // an event, which revalidates this page's loaders
  const before = loaderRequests.length;
  const otherSession = await browser.newContext({ storageState: STORAGE_STATE });
  try {
    const response = await otherSession.request.patch("/api/vendor", {
      data: { vendorID: 1, vendorName: "FreshMart" },
    });
    expect(response.ok()).toBe(true);
  } finally {
    await otherSession.close();
  }
  await expect.poll(() => loaderRequests.length).toBeGreaterThan(before);
});

test("the store app signs in through the browser and its web view gets a session", { tag: "@login" }, async ({
  page,
  browser,
  baseURL,
}) => {
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");

  // The browser: the passkey, then a link back to the app with a code
  const authenticator = await addSavedPasskey(page);
  await page.goto(`/app-sign-in?challenge=${challenge}`);
  const link = await page.getByRole("link", { name: "Return to the app" }).getAttribute("href");
  expect(link).toMatch(/^openenvelopes:\/\/signed-in\?code=/);
  await savePasskey(authenticator);

  // The app's web view: another browser with no session and no passkey
  const context = await browser.newContext({ baseURL, userAgent: "Test OpenEnvelopesApp/0.1", serviceWorkers: "block" });
  const webView = await context.newPage();
  await webView.goto("/");
  await expect(webView.getByRole("link", { name: "Sign in with your browser" })).toHaveAttribute(
    "href",
    "openenvelopes://sign-in",
  );
  await expect(webView.getByRole("link", { name: "Switch budget" })).toHaveAttribute("href", "openenvelopes://budgets");
  await expect(webView.getByRole("button", { name: "Sign in with passkey" })).toHaveCount(0);
  const code = new URL(link).searchParams.get("code");
  await webView.goto(`/app-sign-in#code=${code}&verifier=${verifier}`);
  await webView.waitForURL((url) => url.pathname === "/");
  await expect(webView.getByRole("link", { name: "Dashboard" }).first()).toBeVisible();
  expect((await context.request.get("/api/user")).status()).toBe(200);

  // The account menu leads back to the app's list of budgets
  await webView.getByRole("button", { name: "account of current user" }).click();
  await expect(webView.getByRole("menuitem", { name: "Switch budget" })).toHaveAttribute(
    "href",
    "openenvelopes://budgets",
  );
  await context.close();
});

test("registration is closed once an account exists", { tag: "@login" }, async ({ page }) => {
  await page.goto("/");
  await signInHeading(page).waitFor();
  // The page asks the backend, which says no: the sign-in screen stays
  await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Set up Open Envelopes" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create passkey" })).toHaveCount(0);
});

// The /login page has no dialog to close: signing in there goes to the Dashboard
test("signing in on the /login page goes to the Dashboard", { tag: "@login" }, async ({ page }) => {
  const authenticator = await addSavedPasskey(page);
  await signIn(page, () => page.goto("/login"));
  await expect(page).toHaveURL(/\/$/);
  await expect(dashboardHeading(page)).toBeVisible();
  await savePasskey(authenticator);
});

// A fresh install can restore a backup instead of creating the first account
// (docs/features/device-backups.md, phase 3). Registration is closed in the e2e
// run, so the backend's answers are faked: registration open with a setup
// code, the restore accepted, and the restore finished.
test("a fresh install restores a backup instead of creating an account", { tag: "@login" }, async ({ page }) => {
  await addVirtualAuthenticator(page);
  await page.route("**/api/register/open", (route) => route.fulfill({ json: { open: true, needsCode: true } }));
  let sent;
  await page.route("**/api/register/restore", (route) => {
    sent = route.request();
    route.fulfill({ status: 202, json: { state: "restoring", code: "made-up" } });
  });
  await page.route("**/api/restore-status", (route) => route.fulfill({ json: { state: "restored" } }));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Set up Open Envelopes" })).toBeVisible();
  await page.getByRole("button", { name: "Restore a backup instead" }).click();
  await expect(page.getByRole("heading", { name: "Restore a backup" })).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter the setup code.");
  await page.getByLabel("Setup code").fill("K7QM-3XPD-9TWA");
  await page.getByLabel("Backup file").setInputFiles({
    name: "budget-2022-12-20-0302.sql.gz.enc",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("EBBACKUP1 made-up"),
  });
  await page.getByLabel("Passphrase").fill("correct horse battery staple");
  await page.getByRole("button", { name: "Restore", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Restored" })).toBeVisible({ timeout: 10_000 });
  // The app opens again by itself, now with the household's accounts
  await page.route("**/api/register/open", (route) => route.fulfill({ json: { open: false, needsCode: false } }));
  await page.route("**/api/restored/people", (route) =>
    route.fulfill({ json: [{ userID: 1, userEmail: "alex@example.com" }] }),
  );
  await expect(page.getByRole("heading", { name: "Your budget is back 🎉" })).toBeVisible({ timeout: 10_000 });
  const headers = sent.headers();
  expect(headers["x-setup-code"]).toBe("K7QM-3XPD-9TWA");
  expect(decodeURIComponent(headers["x-backup-passphrase"])).toBe("correct horse battery staple");
  expect(headers["content-type"]).toBe("application/octet-stream");
  expect(sent.postDataBuffer().toString()).toBe("EBBACKUP1 made-up");
});
