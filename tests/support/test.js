// Shared test fixtures. Every test using these:
// - runs with the browser clock pinned to TEST_NOW
// - fails on uncaught page errors, console.error, and /api responses >= 400
//   (React and MUI report prop, key and deprecation problems via console.error)
// - attaches console warnings to the report without failing
//
// `test` gives each test its own browser context. `sharedPageTest` gives all
// of a project's tests the same page. Loading the app takes about 2s in the dev
// server (hundreds of unbundled modules), so use it for many short read-only
// checks that move around the app by client-side navigation (see openPage in
// support/responsive.js) instead of loading it afresh every time.
const { test: base, expect } = require("@playwright/test");
const { TEST_NOW, MUI_X_PLAN } = require("./config.cjs");

// Baselines are recorded on Premium, the default plan. These snapshots render
// differently on Community, so they also have a "-community" copy, used when
// running with TEST_MUI_X_PLAN=community; every other baseline is shared.
// Dashboard: Premium's default toolbar adds undo, redo and pivot buttons.
// The responsive month-picker, account-menu and navigation shots show the Dashboard too.
// Transactions: Premium adds undo and redo buttons to its toolbar (the
// responsive add-row and closed envelope drawer shots show it too; the open
// drawer covers it).
// Envelope transfer: Premium adds undo and redo buttons to its toolbar.
// To add one, list its name here and record the copy with
// `TEST_MUI_X_PLAN=community yarn test:update`.
const COMMUNITY_SNAPSHOTS = new Set([
  "dashboard",
  "month-picker",
  "account-menu",
  "nav-open",
  "nav-collapsed",
  "transactions",
  "transactions-add-row",
  "envelope-transfer",
  "envelopes-closed",
  "net-worth",
  "net-worth-settings",
]);
const snapshotName = (name) =>
  MUI_X_PLAN === "community" && COMMUNITY_SNAPSHOTS.has(name) ? `${name}-community` : name;

// MUI X Premium without a license key logs this with console.error (a
// warning in spirit) once per package, and draws a watermark over the grids
// and charts. Neither is under test and both go away once VITE_MUI_LICENSE_KEY
// is set, so keep them out of the results either way: the message is reported
// as a warning (only this one; any other license problem, such as an invalid
// or expired key, still fails), and the watermark is hidden. It has only
// inline styles, so match those. display: none keeps it out of both ARIA
// snapshots and screenshots.
const MISSING_LICENSE_KEY = /^\*+\s+MUI X: Missing license key\./;
const WATERMARK_SELECTOR = 'div[style*="pointer-events: none"][style*="z-index: 100000"]';

// Runs in the page before its own scripts
function hideLicenseNoise(watermarkSelector) {
  // The development build posts license checks to x-telemetry.mui.com
  globalThis.__MUI_X_TELEMETRY_DISABLED__ = true;
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = `${watermarkSelector} { display: none !important; }`;
    document.head.append(style);
  });
}

// Collects what the checks above look for while a test drives the page
function watchPage(page) {
  const watch = { problems: [], warnings: [] };

  page.on("pageerror", (error) => watch.problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    const text = `${message.text()} (${message.location().url})`;
    if (message.type() === "error" && MISSING_LICENSE_KEY.test(message.text()))
      watch.warnings.push(text);
    else if (message.type() === "error") watch.problems.push(`console.error: ${text}`);
    else if (message.type() === "warning") watch.warnings.push(text);
  });
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400)
      watch.problems.push(
        `HTTP ${response.status()}: ${response.request().method()} ${response.url()}`,
      );
  });
  return watch;
}

async function reportPage(watch, testInfo, allowedProblems) {
  if (watch.warnings.length > 0)
    await testInfo.attach("console-warnings", {
      body: [...new Set(watch.warnings)].join("\n"),
      contentType: "text/plain",
    });

  const unexpected = watch.problems.filter((problem) => !allowedProblems?.test(problem));
  expect(unexpected, "unexpected page errors, console errors or failed API calls").toEqual([]);
}

const test = base.extend({
  // A regex matching problems a test expects, e.g. the 401s before logging in.
  // A single regex because Playwright reads array option values as
  // [value, fixtureOptions].
  allowedProblems: [null, { option: true }],

  page: async ({ page, allowedProblems }, use, testInfo) => {
    const watch = watchPage(page);
    await page.addInitScript(hideLicenseNoise, WATERMARK_SELECTOR);
    await page.clock.setFixedTime(new Date(TEST_NOW));
    await use(page);
    await reportPage(watch, testInfo, allowedProblems);
  },
});

const sharedPageTest = base.extend({
  allowedProblems: [null, { option: true }],

  // One page for all of a project's tests, built from the project's `use`
  // options so it matches the standard context (per-test `test.use`
  // overrides are not seen). Tests must leave it where they found it.
  sharedPage: [
    async ({ browser }, use, workerInfo) => {
      const {
        baseURL,
        viewport,
        isMobile,
        hasTouch,
        deviceScaleFactor,
        userAgent,
        locale,
        timezoneId,
        colorScheme,
        serviceWorkers,
        storageState,
      } = workerInfo.project.use;
      const context = await browser.newContext({
        baseURL,
        viewport,
        isMobile,
        hasTouch,
        deviceScaleFactor,
        userAgent,
        locale,
        timezoneId,
        colorScheme,
        serviceWorkers,
        storageState,
      });
      const page = await context.newPage();
      await page.addInitScript(hideLicenseNoise, WATERMARK_SELECTOR);
      await page.clock.setFixedTime(new Date(TEST_NOW));
      await use({ page, watch: watchPage(page) });
      await context.close();
    },
    { scope: "worker" },
  ],

  page: async ({ sharedPage, allowedProblems }, use, testInfo) => {
    const { page, watch } = sharedPage;
    watch.problems.length = 0;
    watch.warnings.length = 0;
    await use(page);
    // The standard fixtures attach a screenshot of a failed test
    if (testInfo.status !== testInfo.expectedStatus)
      await testInfo
        .attach("screenshot", { body: await page.screenshot(), contentType: "image/png" })
        .catch(() => {});
    await reportPage(watch, testInfo, allowedProblems);
  },
});

module.exports = { test, sharedPageTest, expect, snapshotName };
