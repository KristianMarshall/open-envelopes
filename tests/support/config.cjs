// Shared settings for the test stack. Ports are offset from the dev defaults
// (3000/3003/3306) so tests can run alongside a local dev environment.
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");

// TEST_PORT_OFFSET shifts the three ports and suffixes the MySQL container,
// the saved sign-in (.auth), the status folder (.status), the preview build and
// the report folders, so two checkouts (or two runs) can use the suite at once.
const PORT_OFFSET = Number(process.env.TEST_PORT_OFFSET) || 0;
const SUFFIX = PORT_OFFSET ? `-${PORT_OFFSET}` : "";

module.exports = {
  ROOT,
  BACKEND_DIR: path.join(ROOT, "eb-backend"),
  FRONTEND_DIR: path.join(ROOT, "eb-frontend"),

  PORT_OFFSET,
  SUFFIX,
  FRONTEND_PORT: 13000 + PORT_OFFSET,
  BACKEND_PORT: 13003 + PORT_OFFSET,
  MYSQL_PORT: 13306 + PORT_OFFSET,

  MYSQL_CONTAINER: `eb-test-mysql${SUFFIX}`,
  MYSQL_IMAGE: "mariadb:12.0.2", // the version dev and prod run
  MYSQL_PASSWORD: "eb-test-password",
  MYSQL_DATABASE: "envelopebudget_test",

  // "Today" for both the browser and the backend. The seed data is written
  // around this date so reports and screenshots stay stable over time.
  TEST_NOW: "2022-12-20T12:00:00.000Z",

  TEST_USER_EMAIL: "tester@example.com",
  // The e2e backend's SETUP_CODE: registering the first account needs it
  TEST_SETUP_CODE: "K7QM-3XPD-9TWA",
  // The saved session and passkey of the test user (gitignored)
  AUTH_DIR: path.join(__dirname, "..", `.auth${SUFFIX}`),
  STORAGE_STATE: path.join(__dirname, "..", `.auth${SUFFIX}`, "user.json"),
  // The e2e backend's STATUS_DIR (gitignored), emptied at each start: tests
  // write the backup and updater containers' files into it and remove them
  STATUS_DIR: path.join(__dirname, "..", `.status${SUFFIX}`),
};
