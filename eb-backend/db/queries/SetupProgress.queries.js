// How far the budget is set up: the four steps of the getting-started
// checklist (GET /api/setup-progress, read by the main layout loader), each
// done when the data says so.
const { DateTime } = require("luxon");
const { querySql, tableUpdate, transactionWrapper } = require("../db");
const ApiError = require("../../utils/ApiError");
const { hasOwnEnvelopes } = require("./Category.queries");

// The optional steps (the next-steps list), in the order their skipped IDs
// are stored
const STEP_IDS = [
  "assistant",
  "checkAccount",
  "theme",
  "netWorth",
  "portfolio",
  "invite",
  "install",
  "updates",
];

/** @returns {string[]} the known step IDs in `text` (a comma list, or null), in STEP_IDS order */
function parseSkipped(text) {
  const found = new Set((text ?? "").split(","));
  return STEP_IDS.filter((id) => found.has(id));
}

/** @returns {string|null} the comma list for the column, in STEP_IDS order; null for none */
function skippedText(list) {
  const ids = STEP_IDS.filter((id) => list.includes(id));
  return ids.length ? ids.join(",") : null;
}

/**
 * Reads the body of PATCH /api/setup-progress: `{ step, skipped }` (a step
 * ID and a boolean) or `{ skipped: [] }` (clear them all).
 * @returns {{ step: string, skipped: boolean } | { clear: true }}
 */
function setupSkippedFromBody(body) {
  const keys = Object.keys(body ?? {});
  if (Array.isArray(body?.skipped)) {
    if (keys.length !== 1 || body.skipped.length !== 0)
      throw new ApiError(400, "Send { step, skipped } or { skipped: [] }.");
    return { clear: true };
  }
  if (keys.length !== 2 || body.step === undefined || body.skipped === undefined)
    throw new ApiError(400, "Send { step, skipped } or { skipped: [] }.");
  if (!STEP_IDS.includes(body.step)) throw new ApiError(400, "Unknown step.");
  if (typeof body.skipped !== "boolean")
    throw new ApiError(400, "skipped must be true or false.");
  return { step: body.step, skipped: body.skipped };
}

// One envelope with an amount isn't a budget yet: Got Paid would fill that one
// and leave the rest empty
const ENOUGH_BUDGETS = 3;

/**
 * Whether the envelopes step is done: enough envelopes have an amount, or any
 * has and Got Paid was used (a household may want only one or two).
 * @param {{ budgetedEnvelopes: number, hasGotPaid: number }} row
 */
const hasEnoughBudgets = ({ budgetedEnvelopes, hasGotPaid }) =>
  Number(budgetedEnvelopes) >= (hasGotPaid ? 1 : ENOUGH_BUDGETS);

/**
 * @returns {Promise<{ hasAccount: boolean, budgetAccounts: number, hasBalance: boolean,
 *   hasEnvelopes: boolean, budgetedEnvelopes: number, hasBudgets: boolean, hasPay: boolean,
 *   hasGotPaid: boolean, hasTransactions: boolean, hasNetWorth: boolean,
 *   hasPortfolio: boolean, hasHousehold: boolean, appInstalled: boolean,
 *   inviteToured: boolean, hasAskedAssistant: boolean, hasCheckedAccount: boolean, skipped: string[] }>} a budget account that isn't ended (and how
 *   many: the Portfolio's set-up tour notices a plain account added in place of
 *   an investment one), and one with
 *   money in it (a starting balance or any transaction: the starter accounts
 *   are $0); an envelope of the budget's own, how many have an amount
 *   (the starter envelopes are $0) and whether that's enough (hasEnoughBudgets); a budget on Available to Budget (the pay); a
 *   Got Paid transfer;
 *   then a transaction that isn't an account's starting balance, a Net Worth
 *   entry, an investment account with an activity, a second user, whether the
 *   app has run installed, whether someone finished the invite tour, a saved chat with
 *   the assistant, whether an open account was ever checked against the bank,
 *   and the next steps the household skipped
 */
async function getSetupProgress() {
  const [[row], hasEnvelopes] = await Promise.all([
    querySql(
      `SELECT EXISTS (SELECT 1 FROM account WHERE endTransactionID IS NULL) AS hasAccount,
              (SELECT COUNT(*) FROM account WHERE endTransactionID IS NULL) AS budgetAccounts,
              EXISTS (SELECT 1 FROM transaction t JOIN account a ON a.accountID = t.accountID
                      WHERE a.endTransactionID IS NULL AND t.transactionAmt <> 0) AS hasBalance,
              (SELECT COUNT(*) FROM category
                      WHERE categoryDeleted = 0 AND categoryID NOT IN (1, 2) AND categoryBudget > 0) AS budgetedEnvelopes,
              EXISTS (SELECT 1 FROM category WHERE categoryID = 1 AND categoryBudget > 0) AS hasPay,
              -- Got Paid numbers its transfers by the month's paycheque
              EXISTS (SELECT 1 FROM categoryTransfer WHERE catTranAutoTran IS NOT NULL) AS hasGotPaid,
              EXISTS (SELECT 1 FROM transaction t
                      WHERE NOT EXISTS (SELECT 1 FROM account a WHERE a.startTransactionID = t.transactionID)) AS hasTransactions,
              EXISTS (SELECT 1 FROM netWorth) AS hasNetWorth,
              EXISTS (SELECT 1 FROM portfolioAccount p JOIN portfolioActivity pa ON pa.portfolioAccountID = p.portfolioAccountID
                      WHERE p.portfolioAccountDeleted = 0) AS hasPortfolio,
              (SELECT COUNT(*) FROM user) > 1 AS hasHousehold,
              (SELECT appInstalledAt IS NOT NULL FROM appSettings WHERE appSettingsID = 1) AS appInstalled,
              (SELECT inviteTouredAt IS NOT NULL FROM appSettings WHERE appSettingsID = 1) AS inviteToured,
              EXISTS (SELECT 1 FROM assistantConversation) AS hasAskedAssistant,
              EXISTS (SELECT 1 FROM account WHERE endTransactionID IS NULL AND accountCheckedDate IS NOT NULL) AS hasCheckedAccount,
              (SELECT setupSkipped FROM appSettings WHERE appSettingsID = 1) AS setupSkipped;`
    ),
    hasOwnEnvelopes(),
  ]);
  return {
    hasAccount: Boolean(row.hasAccount),
    budgetAccounts: Number(row.budgetAccounts),
    hasBalance: Boolean(row.hasBalance),
    hasEnvelopes,
    budgetedEnvelopes: Number(row.budgetedEnvelopes),
    hasBudgets: hasEnoughBudgets(row),
    hasPay: Boolean(row.hasPay),
    hasGotPaid: Boolean(row.hasGotPaid),
    hasTransactions: Boolean(row.hasTransactions),
    hasNetWorth: Boolean(row.hasNetWorth),
    hasPortfolio: Boolean(row.hasPortfolio),
    hasHousehold: Boolean(row.hasHousehold),
    appInstalled: Boolean(row.appInstalled),
    inviteToured: Boolean(row.inviteToured),
    hasAskedAssistant: Boolean(row.hasAskedAssistant),
    hasCheckedAccount: Boolean(row.hasCheckedAccount),
    skipped: parseSkipped(row.setupSkipped),
  };
}

/**
 * Skips or unskips one next step, or clears them all. Read and written in one
 * transaction with the row locked, so two members changing different steps at
 * once keep both.
 * @returns {Promise<string[]>} the skipped step IDs now
 */
async function updateSkipped(change, eventSourceID) {
  let skipped = [];
  await transactionWrapper(async (connection) => {
    const [row] = await querySql(
      `SELECT setupSkipped FROM appSettings WHERE appSettingsID = 1 FOR UPDATE;`,
      [],
      connection
    );
    const current = parseSkipped(row?.setupSkipped);
    if (change.clear) skipped = [];
    else if (change.skipped) skipped = [...current, change.step];
    else skipped = current.filter((id) => id !== change.step);
    await tableUpdate(
      "appSettings",
      { appSettingsID: 1, setupSkipped: skippedText(skipped) },
      "appSettingsID",
      eventSourceID,
      connection
    );
  });
  return parseSkipped(skippedText(skipped));
}

/** Notes that the app has run installed (the first time only). No SSE event: tableUpdate can't be conditional. */
async function markInstalled() {
  await querySql(
    `UPDATE appSettings SET appInstalledAt = NOW() WHERE appSettingsID = 1 AND appInstalledAt IS NULL;`
  );
}

/** Notes that someone finished the invite tour (the first time only); through tableUpdate, so other tabs revalidate. */
async function markInviteToured(eventSourceID) {
  const [row] = await querySql(
    `SELECT inviteTouredAt IS NOT NULL AS toured FROM appSettings WHERE appSettingsID = 1;`
  );
  if (row?.toured) return;
  await tableUpdate(
    "appSettings",
    { appSettingsID: 1, inviteTouredAt: DateTime.now().toFormat("yyyy-LL-dd HH:mm:ss") },
    "appSettingsID",
    eventSourceID
  );
}

module.exports = {
  getSetupProgress,
  hasEnoughBudgets,
  parseSkipped,
  skippedText,
  setupSkippedFromBody,
  updateSkipped,
  markInstalled,
  markInviteToured,
};
