// Shared test fixture. Every test using this `test`:
// - runs with the browser clock pinned to TEST_NOW
// - fails on uncaught page errors, console.error, and /api responses >= 400
//   (React and MUI report prop, key and deprecation problems via console.error)
// - attaches console warnings to the report without failing
const { test: base, expect } = require("@playwright/test");
const { TEST_NOW } = require("./config.cjs");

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
      if (message.type() === "error") problems.push(`console.error: ${text}`);
      if (message.type() === "warning") warnings.push(text);
    });
    page.on("response", (response) => {
      if (response.url().includes("/api/") && response.status() >= 400)
        problems.push(
          `HTTP ${response.status()}: ${response.request().method()} ${response.url()}`,
        );
    });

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

// Mask for screenshots: the app title shows " - Development" in dev mode and
// the release version. It fills the toolbar's free width, so the masked area
// is the same size in dev and production builds.
const appTitleMask = (page) => page.getByRole("banner").getByText(/^Envelope Budget/);

module.exports = { test, expect, appTitleMask };
