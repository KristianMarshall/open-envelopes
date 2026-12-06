// Opening the app in the sample budget (eb-frontend/src/SampleBudget/), for
// specs/sample-budget.spec.js and the sample's screenshots. The app reads the
// mode from sessionStorage when it loads; the init script sets it before the
// first page of the test only, so Leave (which clears it and reloads) goes
// back to the user's own budget.

/**
 * Makes the test's first page load in the sample budget, and records every
 * request to the server from then on, which the test expects to stay empty.
 * @returns {Promise<{ requests: string[], stop: () => void }>} `stop` ends
 *   the recording (before leaving the sample)
 */
async function enterSampleBudget(page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("sampleBudgetTest")) return;
    sessionStorage.setItem("sampleBudgetTest", "1");
    sessionStorage.setItem("sampleBudget", "1");
  });
  const requests = [];
  const record = (request) => {
    if (/^\/(api|mcp|oauth)(\/|$)/.test(new URL(request.url()).pathname))
      requests.push(`${request.method()} ${request.url()}`);
  };
  page.on("request", record);
  return { requests, stop: () => page.off("request", record) };
}

// For the first check after a click that reloads the page into the sample
// or out of it (a tour's choice, the welcome, Leave). The reload loads every
// module again, which the dev server can take over 5 seconds to serve while
// the full suite keeps it busy; a page.goto has its own, longer timeout
const RELOADED = { timeout: 15_000 };

module.exports = { enterSampleBudget, RELOADED };
