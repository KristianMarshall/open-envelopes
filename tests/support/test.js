// Shared test fixture. Every test using this `test`:
// - runs with the browser clock pinned to TEST_NOW
// - fails on uncaught page errors, console.error, and /api responses >= 400
//   (React and MUI report prop, key and deprecation problems via console.error)
// - attaches console warnings to the report without failing
const { test: base, expect } = require("@playwright/test");
const { TEST_NOW, MUI_X_PLAN } = require("./config.cjs");

// Baselines are recorded on Premium, the default plan. These snapshots render
// differently on Community, so they also have a "-community" copy, used when
// running with TEST_MUI_X_PLAN=community; every other baseline is shared.
// Dashboard: Premium's default toolbar adds undo, redo and pivot buttons.
// To add one, list its name here and record the copy with
// `TEST_MUI_X_PLAN=community yarn test:update`.
const COMMUNITY_SNAPSHOTS = new Set(["dashboard", "transactions"]);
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

const test = base.extend({
  // A regex matching problems a test expects, e.g. the 401s before logging in.
  // A single regex because Playwright reads array option values as
  // [value, fixtureOptions].
  allowedProblems: [null, { option: true }],

  page: async ({ page, allowedProblems }, use, testInfo) => {
    const problems = [];
    const warnings = [];

    page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
      const text = `${message.text()} (${message.location().url})`;
      if (message.type() === "error" && MISSING_LICENSE_KEY.test(message.text()))
        warnings.push(text);
      else if (message.type() === "error") problems.push(`console.error: ${text}`);
      else if (message.type() === "warning") warnings.push(text);
    });
    page.on("response", (response) => {
      if (response.url().includes("/api/") && response.status() >= 400)
        problems.push(
          `HTTP ${response.status()}: ${response.request().method()} ${response.url()}`,
        );
    });

    await page.addInitScript(hideLicenseNoise, WATERMARK_SELECTOR);
    await page.clock.setFixedTime(new Date(TEST_NOW));
    await use(page);

    if (warnings.length > 0)
      await testInfo.attach("console-warnings", {
        body: [...new Set(warnings)].join("\n"),
        contentType: "text/plain",
      });

    const unexpected = problems.filter(
      (problem) => !allowedProblems?.test(problem),
    );
    expect(unexpected, "unexpected page errors, console errors or failed API calls").toEqual([]);
  },
});

module.exports = { test, expect, snapshotName };
