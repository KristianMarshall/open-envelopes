// Runs once before the other projects: loads the seed data into the fresh
// database, then registers the test user and saves its passkey and session.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { test: setup } = require("./support/test");
const { addVirtualAuthenticator, savePasskey, registerFirstUser } = require("./support/passkey");
const {
  MYSQL_CONTAINER,
  MYSQL_PASSWORD,
  MYSQL_DATABASE,
  TEST_USER_EMAIL,
  STORAGE_STATE,
} = require("./support/config.cjs");

setup("seed database", () => {
  execFileSync(
    "docker",
    ["exec", "-i", MYSQL_CONTAINER, "mariadb", "-uroot", `-p${MYSQL_PASSWORD}`, MYSQL_DATABASE],
    { input: fs.readFileSync(path.join(__dirname, "fixtures", "seed.sql")), stdio: ["pipe", "pipe", "pipe"] },
  );
});

setup.describe(() => {
  // Every loader and the event stream return 401 until registration finishes
  setup.use({ allowedProblems: /401|EventSource failed/ });

  setup("register test user", async ({ page }) => {
    const authenticator = await addVirtualAuthenticator(page);
    await registerFirstUser(page, TEST_USER_EMAIL);
    await savePasskey(authenticator);
    // The assistant's notice ("Before you ask") was answered; its own test clears this
    await page.evaluate(() => localStorage.setItem("assistantAgreedServices", '["Anthropic"]'));
    await page.context().storageState({ path: STORAGE_STATE });
  });
});
