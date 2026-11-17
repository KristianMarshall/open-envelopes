// Passkey sign-in through the real UI, using Chromium's virtual authenticator
// with the test user's saved passkey. Starts logged out, so 401s are expected.
const { test, expect } = require("../support/test");
const { addSavedPasskey, savePasskey, submitLoginForm } = require("../support/passkey");
const { TEST_USER_EMAIL, STORAGE_STATE } = require("../support/config.cjs");

test.use({ allowedProblems: /401/ });

const dashboardHeading = (page) => page.getByRole("heading", { name: "December 2022" });

test("sign in, log out and sign back in with a passkey", { tag: "@login" }, async ({ page }) => {
  const authenticator = await addSavedPasskey(page);
  const streamRequests = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/events") streamRequests.push(request);
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  // The page has asked whether registration is open and hidden the link
  await expect(page.getByRole("button", { name: "Register" })).toHaveCount(0);
  await expect(page).toHaveScreenshot("sign-in.png");
  // No event stream while signed out
  expect(streamRequests).toHaveLength(0);

  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(dashboardHeading(page)).toBeVisible();
  await expect.poll(() => streamRequests.length).toBe(1);

  await page.getByRole("button", { name: "account of current user" }).click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();

  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(dashboardHeading(page)).toBeVisible();
  // Signing back in opens a fresh stream for the new session
  await expect.poll(() => streamRequests.length).toBe(2);
  await savePasskey(authenticator);

  // The session survives a reload
  await page.reload();
  await expect(dashboardHeading(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign In" })).toHaveCount(0);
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

  await page.goto("/");
  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(dashboardHeading(page)).toBeVisible();
  await expect.poll(() => streams.length).toBe(1);

  // Expire the session: the browser no longer has its cookie. The page still
  // shows the data it loaded, until the next API call fails with a 401.
  await page.context().clearCookies();
  await page.getByRole("link", { name: "Transactions" }).first().click();

  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  // No error page behind the dialog
  await expect(page.getByRole("heading", { name: "Oops!" })).toHaveCount(0);
  // The stream was closed: no new one while signed out
  await page.waitForTimeout(500);
  expect(streams).toHaveLength(1);

  // Signing in again keeps the user on the page they were on, with a new stream
  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(page).toHaveURL(/\/transactions$/);
  await expect(page.getByRole("heading", { name: "Sign In" })).toHaveCount(0);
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

test("registration is closed once an account exists", { tag: "@login" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Sign In" }).waitFor();
  // The page asks the backend, which says no, and hides the link
  await expect(page.getByRole("button", { name: "Submit" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Register" })).toHaveCount(0);
  await expect(page.getByText("No account yet")).toHaveCount(0);
});

// The /login page has no dialog to close: signing in there goes to the Dashboard
test("signing in on the /login page goes to the Dashboard", { tag: "@login" }, async ({ page }) => {
  const authenticator = await addSavedPasskey(page);
  await page.goto("/login");
  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(page).toHaveURL(/\/$/);
  await expect(dashboardHeading(page)).toBeVisible();
  await savePasskey(authenticator);
});
