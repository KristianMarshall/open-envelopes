// @ts-check
const { defineConfig, devices } = require("@playwright/test");
const {
  BACKEND_DIR,
  FRONTEND_DIR,
  FRONTEND_PORT,
  BACKEND_PORT,
  MYSQL_PORT,
  MYSQL_CONTAINER,
  SUFFIX,
  MYSQL_IMAGE,
  MYSQL_PASSWORD,
  MYSQL_DATABASE,
  TEST_NOW,
  STORAGE_STATE,
  TEST_SETUP_CODE,
  STATUS_DIR,
  BACKUPS_DIR,
  BACKUP_FILES,
} = require("./support/config.cjs");
const { DEVICES } = require("./support/devices.cjs");

const frontendUrl = `http://localhost:${FRONTEND_PORT}`;
const backendUrl = `http://localhost:${BACKEND_PORT}`;

// TEST_API=1 (yarn test:api) runs only "setup" and the "api" project: the
// API's rules over HTTP, without opening a page per test.
const apiOnly = Boolean(process.env.TEST_API);

// One project per screen size (support/devices.cjs). Every device runs the
// layout checks; the author's three also get screenshot baselines. Like
// "pages" they only read, so they run before "interactions" edits the data.
const deviceProject = (prefix, testMatch, device) => ({
  name: `${prefix}-${device.name}`,
  testMatch,
  dependencies: ["setup"],
  metadata: { device },
  use: {
    storageState: STORAGE_STATE,
    viewport: { width: device.width, height: device.height },
    isMobile: device.touch,
    hasTouch: device.touch,
    deviceScaleFactor: 1,
  },
});
const screenProjects = DEVICES.filter((device) => device.baseline).map((device) =>
  deviceProject("screens", /responsive-screens\.spec\.js/, device),
);
// TEST_QUICK=1 (yarn test:quick) keeps the layout checks to the baseline devices
const layoutProjects = DEVICES.filter((device) => !process.env.TEST_QUICK || device.baseline).map(
  (device) => deviceProject("layout", /responsive-layout\.spec\.js/, device),
);

// TEST_TAGS runs only the tests tagged with one of the given tags (the `tag`
// option of test() and test.describe()): "@transactions", or several joined
// with "|" or ",", e.g. "@transactions|@net-worth". It is applied to every
// project but "setup" (which seeds the database), so dependency projects are
// filtered too, which the command line's --grep doesn't do.
const tagGrep = process.env.TEST_TAGS
  ? new RegExp(
      process.env.TEST_TAGS.split(/[|,]/)
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map((tag) => `${tag}(?![\\w-])`)
        .join("|"),
    )
  : undefined;
const filtered = (project) => (tagGrep ? { ...project, grep: tagGrep } : project);

// `yarn test` runs against the Vite dev server, where React and MUI report
// development warnings. `yarn test:preview` builds the production bundle into
// tests/.preview-dist (with the port offset's suffix) and serves that instead.
const previewDist = `../tests/.preview-dist${SUFFIX}`;
const frontendCommand =
  process.env.TEST_FRONTEND === "preview"
    ? `yarn vite build --outDir ${previewDist} --emptyOutDir && ` +
      `yarn vite preview --outDir ${previewDist} --port ${FRONTEND_PORT} --strictPort`
    : `yarn vite --port ${FRONTEND_PORT} --strictPort`;

// Every project that only reads; the ones that write wait for all of them
const readOnlyProjects = [
  "login",
  "pages",
  ...screenProjects.map((project) => project.name),
  ...layoutProjects.map((project) => project.name),
];

// specs/api.spec.js: requests with the saved session, straight to the backend
const apiProject = (dependencies) => ({
  name: "api",
  testMatch: /api\.spec\.js/,
  fullyParallel: true,
  dependencies,
  use: { storageState: STORAGE_STATE, baseURL: backendUrl },
});

module.exports = defineConfig({
  testDir: ".",
  // The read-only projects (pages, screens-*, layout-*, login) run side by
  // side; "interactions" edits the shared database, so it runs alone and
  // serially afterwards (see its dependencies). TEST_WORKERS=1 for a busy machine.
  fullyParallel: false,
  workers: Number(process.env.TEST_WORKERS) || 4,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: `playwright-report${SUFFIX}` }]],
  outputDir: `test-results${SUFFIX}`,
  timeout: 30_000,
  // Text snapshots (ARIA trees) are platform independent
  snapshotPathTemplate: "{testDir}/screenshots/{testFileName}/{arg}{ext}",
  expect: {
    // Font rendering differs between platforms, so screenshots are per platform
    toHaveScreenshot: {
      // Renders are deterministic, so keep this tight; a ratio of the full
      // page let a changed legend icon through
      maxDiffPixels: 20,
      stylePath: "./support/screenshot.css",
      pathTemplate: "{testDir}/screenshots/{testFileName}/{arg}-{platform}{ext}",
    },
  },
  use: {
    ...devices["Desktop Chrome"],
    baseURL: frontendUrl,
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    timezoneId: "UTC",
    colorScheme: "light",
    // The PWA service worker is enabled in dev and would cache responses
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /global\.setup\.js/ },
    ...(apiOnly ? [apiProject(["setup"])] : [
      {
        // Deletes the test user and the whole budget: after everything else
        name: "account-deletion",
        testMatch: /account-deletion\.spec\.js/,
        dependencies: ["interactions"],
        use: { storageState: STORAGE_STATE },
      },
      // After the read-only projects (a successful PATCH sends an SSE event,
      // which would revalidate their pages) and before "interactions"
      apiProject(readOnlyProjects),
      {
        // Read-only checks and screenshots run before anything edits the data,
        // and the sample budget, which never reaches the server
        name: "pages",
        testMatch: /(pages|sample-budget)\.spec\.js/,
        // Each test has its own context and nothing is written
        fullyParallel: true,
        dependencies: ["setup"],
        use: { storageState: STORAGE_STATE },
      },
      ...screenProjects,
      ...layoutProjects,
      {
        name: "interactions",
        testMatch: /interactions\.spec\.js/,
        // Starts only when every other project is done: it edits the data (SSE
        // would revalidate pages still open elsewhere), and it and "login" both
        // sign in with the saved passkey, whose signature counter must keep increasing.
        dependencies: [...readOnlyProjects, "api"],
        // The user's desktop size (no baselines here): at 1440 the docked
        // Accounts panel leaves the Transactions grid too little room, and it
        // scrolls sideways, which the cell clicks of these tests aren't made for
        use: { storageState: STORAGE_STATE, viewport: { width: 1920, height: 1080 } },
      },
      {
        name: "login",
        testMatch: /login\.spec\.js/,
        dependencies: ["setup"],
      },
    ]).map(filtered),
  ],
  globalTeardown: "./support/teardown.cjs",
  webServer: [
    {
      // Starts a fresh in-memory MariaDB (replacing any left over from an
      // interrupted run), an empty status folder and a backups folder, then the backend, which
      // only listens once the schema is set up. Playwright starts web servers
      // before globalSetup, so the container can't be started there.
      command:
        `docker rm -f ${MYSQL_CONTAINER} >/dev/null 2>&1; ` +
        `docker run -d --rm --name ${MYSQL_CONTAINER} -p ${MYSQL_PORT}:3306 ` +
        `--tmpfs /var/lib/mysql -e MYSQL_ROOT_PASSWORD=${MYSQL_PASSWORD} ${MYSQL_IMAGE} >/dev/null && ` +
        `rm -rf "${STATUS_DIR}" && mkdir -p "${STATUS_DIR}" && ` +
        `rm -rf "${BACKUPS_DIR}" && mkdir -p "${BACKUPS_DIR}" && ` +
        BACKUP_FILES.map(
          ({ name, time }) =>
            `printf -- '-- MariaDB dump of ${name}\\n' | gzip > "${BACKUPS_DIR}/${name}" && ` +
            `touch -d "${time}" "${BACKUPS_DIR}/${name}" && `,
        ).join("") +
        "exec node -r ../tests/support/fixed-clock.cjs index.js",
      cwd: BACKEND_DIR,
      url: `${backendUrl}/api/user`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        TEST_NOW,
        TZ: "UTC",
        PORT: String(BACKEND_PORT),
        NODE_ENV: "test",
        // The suite sends more than the default 5000 requests in 15 minutes
        RATE_LIMIT: "100000",
        // and signs in more often than a person would from one IP
        AUTH_RATE_LIMIT: "100000",
        // The assistant answers from a scripted model; no key needed
        ASSISTANT_PROVIDER: "mock",
        PRICE_SOURCE: "mock",
        // The update check answers 1.0.0 (older than the app: no dot) and
        // never asks GitHub
        UPDATE_SOURCE: "mock",
        // Send feedback is on, and sends nothing
        FEEDBACK_SOURCE: "mock",
        // Page visits are counted, as on the hosted households
        USAGE_ANALYTICS: "1",
        // The status folder the backup and updater containers share with the
        // backend; empty (both report null) until a test writes their files
        STATUS_DIR,
        // Settings > Backups' folder, with the made-up backups above
        BACKUPS_DIR,
        ASSISTANT_RATE_LIMIT: "100000",
        // Lets the tests save a provider's key (32 bytes in base64; a test-only value)
        ASSISTANT_SECRET_KEY: "dGVzdC1hc3Npc3RhbnQtc2VjcmV0LWtleS0zMmJ5dGU=",
        // The MCP server and its OAuth endpoints, reached through the Vite
        // dev server like the app (see the "@mcp" tests)
        MCP_ENABLED: "1",
        PUBLIC_URL: frontendUrl,
        CORS_ORIGIN: frontendUrl,
        SESSION_SECRET: "eb-test-session-secret",
        SETUP_CODE: TEST_SETUP_CODE,
        MYSQL_HOST: "127.0.0.1",
        MYSQL_PORT: String(MYSQL_PORT),
        MYSQL_USER: "root",
        MYSQL_PASSWORD,
        MYSQL_DATABASE,
      },
    },
    {
      command: frontendCommand,
      cwd: FRONTEND_DIR,
      url: frontendUrl,
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
      stderr: "pipe",
      env: {
        BACKEND_PROXY_TARGET: `http://localhost:${BACKEND_PORT}`,
        // Override eb-frontend/.env so API calls go through the dev proxy
        VITE_APP_BACKEND_URL: "",
        VITE_APP_BACKEND_PORT: "",
        VITE_APP_OPEN_BROWSER: "false",
        // VITE_MUI_LICENSE_KEY is left alone: tests pass with or without a key
      },
    },
  ],
});
