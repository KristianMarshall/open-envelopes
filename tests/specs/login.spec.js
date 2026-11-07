// Passkey sign-in through the real UI, using Chromium's virtual authenticator
// with the test user's saved passkey. Starts logged out, so 401s are expected.
const { test, expect } = require("../support/test");
const { addSavedPasskey, savePasskey, submitLoginForm } = require("../support/passkey");
const { TEST_USER_EMAIL } = require("../support/config.cjs");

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

test("registration is closed once an account exists", { tag: "@login" }, async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Sign In" }).waitFor();
  await page.getByRole("button", { name: "Register" }).click();
  await page.getByLabel("Email or Username").fill("someone-else@example.com");
  await page.getByRole("button", { name: "Submit" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "401" })).toHaveText(
    "401: Sign in before registering another passkey",
  );
  await expect(page.getByRole("heading", { name: "Register" })).toBeVisible();
});
