// How far the budget is set up: the four steps of the getting-started
// checklist (GET /api/setup-progress, read by the main layout loader), each
// done when the data says so.
const { querySql } = require("../db");
const { hasOwnEnvelopes } = require("./Category.queries");

/**
 * @returns {Promise<{ hasAccount: boolean, hasEnvelopes: boolean,
 *   hasPay: boolean, hasGotPaid: boolean }>} a budget account that isn't
 *   ended, an envelope of the budget's own, a budget on Available to Budget
 *   (the pay) and a Got Paid transfer
 */
async function getSetupProgress() {
  const [[row], hasEnvelopes] = await Promise.all([
    querySql(
      `SELECT EXISTS (SELECT 1 FROM account WHERE endTransactionID IS NULL) AS hasAccount,
              EXISTS (SELECT 1 FROM category WHERE categoryID = 1 AND categoryBudget > 0) AS hasPay,
              -- Got Paid numbers its transfers by the month's paycheque
              EXISTS (SELECT 1 FROM categoryTransfer WHERE catTranAutoTran IS NOT NULL) AS hasGotPaid;`
    ),
    hasOwnEnvelopes(),
  ]);
  return {
    hasAccount: Boolean(row.hasAccount),
    hasEnvelopes,
    hasPay: Boolean(row.hasPay),
    hasGotPaid: Boolean(row.hasGotPaid),
  };
}

module.exports = { getSetupProgress };
