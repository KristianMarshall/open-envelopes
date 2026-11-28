// How far the budget is set up: the four steps of the getting-started
// checklist (GET /api/setup-progress, read by the main layout loader), each
// done when the data says so.
const { querySql } = require("../db");
const { hasOwnEnvelopes } = require("./Category.queries");

/**
 * @returns {Promise<{ hasAccount: boolean, hasBalance: boolean,
 *   hasEnvelopes: boolean, hasBudgets: boolean, hasPay: boolean,
 *   hasGotPaid: boolean }>} a budget account that isn't ended, and one with
 *   money in it (a starting balance or any transaction: the starter accounts
 *   are $0); an envelope of the budget's own, and one with an amount (the
 *   starter envelopes are $0); a budget on Available to Budget (the pay); a
 *   Got Paid transfer
 */
async function getSetupProgress() {
  const [[row], hasEnvelopes] = await Promise.all([
    querySql(
      `SELECT EXISTS (SELECT 1 FROM account WHERE endTransactionID IS NULL) AS hasAccount,
              EXISTS (SELECT 1 FROM transaction t JOIN account a ON a.accountID = t.accountID
                      WHERE a.endTransactionID IS NULL AND t.transactionAmt <> 0) AS hasBalance,
              EXISTS (SELECT 1 FROM category
                      WHERE categoryDeleted = 0 AND categoryID NOT IN (1, 2) AND categoryBudget > 0) AS hasBudgets,
              EXISTS (SELECT 1 FROM category WHERE categoryID = 1 AND categoryBudget > 0) AS hasPay,
              -- Got Paid numbers its transfers by the month's paycheque
              EXISTS (SELECT 1 FROM categoryTransfer WHERE catTranAutoTran IS NOT NULL) AS hasGotPaid;`
    ),
    hasOwnEnvelopes(),
  ]);
  return {
    hasAccount: Boolean(row.hasAccount),
    hasBalance: Boolean(row.hasBalance),
    hasEnvelopes,
    hasBudgets: Boolean(row.hasBudgets),
    hasPay: Boolean(row.hasPay),
    hasGotPaid: Boolean(row.hasGotPaid),
  };
}

module.exports = { getSetupProgress };
