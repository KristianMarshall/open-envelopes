// Shared settings for the test stack. Ports are offset from the dev defaults
// (3000/3003/3306) so tests can run alongside a local dev environment.
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");

// Which MUI X packages the app under test uses: "premium" (the default) or
// "community" (TEST_MUI_X_PLAN=community, or `yarn test:community`). Passed to
// Vite as VITE_MUI_X_PLAN, so eb-frontend/.env doesn't decide it.
const MUI_X_PLAN = process.env.TEST_MUI_X_PLAN || "premium";
if (!["premium", "community"].includes(MUI_X_PLAN))
  throw new Error(`TEST_MUI_X_PLAN must be premium or community, not "${MUI_X_PLAN}"`);

module.exports = {
  ROOT,
  BACKEND_DIR: path.join(ROOT, "eb-backend"),
  FRONTEND_DIR: path.join(ROOT, "eb-frontend"),
  MUI_X_PLAN,

  FRONTEND_PORT: 13000,
  BACKEND_PORT: 13003,
  MYSQL_PORT: 13306,

  MYSQL_CONTAINER: "eb-test-mysql",
  MYSQL_IMAGE: "mysql:8.4",
  MYSQL_PASSWORD: "eb-test-password",
  MYSQL_DATABASE: "envelopebudget_test",

  // "Today" for both the browser and the backend. The seed data is written
  // around this date so reports and screenshots stay stable over time.
  TEST_NOW: "2022-12-20T12:00:00.000Z",

  TEST_USER_EMAIL: "tester@example.com",
  STORAGE_STATE: path.join(__dirname, "..", ".auth", "user.json"),
};
