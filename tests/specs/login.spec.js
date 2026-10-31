// Passkey sign-in through the real UI, using Chromium's virtual authenticator
// with the test user's saved passkey. Starts logged out, so 401s are expected.
const { test, expect, appTitleMask } = require("../support/test");
const { addSavedPasskey, savePasskey, submitLoginForm } = require("../support/passkey");
const { TEST_USER_EMAIL } = require("../support/config.cjs");

test.use({ allowedProblems: /401|EventSource failed/ });

const dashboardHeading = (page) => page.getByRole("heading", { name: "December 2022" });

test("sign in, log out and sign back in with a passkey", async ({ page }) => {
  const authenticator = await addSavedPasskey(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  await expect(page).toHaveScreenshot("sign-in.png", { mask: [appTitleMask(page)] });

  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(dashboardHeading(page)).toBeVisible();

  await page.getByRole("button", { name: "account of current user" }).click();
  await page.getByRole("menuitem", { name: "Logout" }).click();
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();

  await submitLoginForm(page, TEST_USER_EMAIL);
  await expect(dashboardHeading(page)).toBeVisible();
  await savePasskey(authenticator);

  // The session survives a reload
  await page.reload();
  await expect(dashboardHeading(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign In" })).toHaveCount(0);
});

test("registration is closed once an account exists", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Sign In" }).waitFor();
  await page.getByRole("button", { name: "Register" }).click();
  await page.getByLabel("Email or Username").fill("someone-else@example.com");
  await page.getByRole("button", { name: "Submit" }).click();

  // The server says "Sign in before registering another passkey", but the
  // client shows every 401 as a generic message
  await expect(page.getByRole("alert").filter({ hasText: "401" })).toHaveText("401: Unauthorized");
  await expect(page.getByRole("heading", { name: "Register" })).toBeVisible();
});
