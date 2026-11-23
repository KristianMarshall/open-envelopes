// An investment account's funding envelope: every transaction in it counts as
// a deposit or withdrawal of the account (readActivities reads them, nothing
// is copied). Settings > Accounts previews a link (previewFunding), then links
// or unlinks; the route syncs the linked Net Worth items afterwards.
const ApiError = require("../../utils/ApiError");
const { querySql, tableUpdate, transactionWrapper } = require("../db");
const { lockAccount } = require("./PortfolioNetWorth.queries");

// Available to Budget and Account Transfer
const BUILT_IN_ENVELOPES = [1, 2];

/**
 * Checks that the envelope can fund the account: one of the user's own, not
 * deleted, and not funding another account.
 *
 * @throws {ApiError} 400 otherwise.
 */
async function checkEnvelope(accountID, categoryID, connection) {
  if (BUILT_IN_ENVELOPES.includes(categoryID))
    throw new ApiError(
      400,
      "Available to Budget and Account Transfer can't fund an investment account."
    );
  const [envelope] = await querySql(
    `SELECT c.categoryName, c.categoryDeleted,
            p.portfolioAccountID, p.portfolioAccountName
     FROM category c
     LEFT JOIN portfolioAccount p ON p.fundingCategoryID = c.categoryID
     WHERE c.categoryID = ?;`,
    [categoryID],
    connection
  );
  if (!envelope || envelope.categoryDeleted)
    throw new ApiError(400, "Choose an envelope that exists.");
  if (
    envelope.portfolioAccountID != null &&
    envelope.portfolioAccountID !== accountID
  )
    throw new ApiError(
      400,
      `${envelope.categoryName} already funds ${envelope.portfolioAccountName}.`
    );
}

/**
 * What linking the envelope would do: its non-zero transactions (`count`,
 * `firstDate`, `lastDate`, `totalIn` to the account and `totalOut` of it) and
 * the deposits and withdrawals typed in the account, which would count twice
 * if they are also in the envelope. Totals are positive dollars.
 */
async function previewFunding(accountID, categoryID) {
  await lockAccount(accountID);
  await checkEnvelope(accountID, categoryID);
  const [[transfers], [typed]] = await Promise.all([
    querySql(
      `SELECT COUNT(*) AS count,
              DATE_FORMAT(MIN(transactionDate), '%Y-%m-%d') AS firstDate,
              DATE_FORMAT(MAX(transactionDate), '%Y-%m-%d') AS lastDate,
              COALESCE(SUM(IF(transactionAmt < 0, -transactionAmt, 0)), 0) AS totalIn,
              COALESCE(SUM(IF(transactionAmt > 0, transactionAmt, 0)), 0) AS totalOut
       FROM transaction
       WHERE categoryID = ? AND transactionAmt <> 0;`,
      [categoryID]
    ),
    querySql(
      `SELECT COALESCE(SUM(activityType = 'deposit'), 0) AS typedDeposits,
              COALESCE(SUM(IF(activityType = 'deposit', activityAmount, 0)), 0) AS typedDepositTotal,
              COALESCE(SUM(activityType = 'withdrawal'), 0) AS typedWithdrawals,
              COALESCE(SUM(IF(activityType = 'withdrawal', -activityAmount, 0)), 0) AS typedWithdrawalTotal
       FROM portfolioActivity
       WHERE portfolioAccountID = ?
         AND activityType IN ('deposit', 'withdrawal');`,
      [accountID]
    ),
  ]);
  return { ...transfers, ...typed };
}

/** Makes the envelope the account's funding envelope. */
async function linkFunding(accountID, categoryID, source) {
  await transactionWrapper(async (connection) => {
    await lockAccount(accountID, connection);
    await checkEnvelope(accountID, categoryID, connection);
    await tableUpdate(
      "portfolioAccount",
      { portfolioAccountID: accountID, fundingCategoryID: categoryID },
      "portfolioAccountID",
      source,
      connection
    );
  });
  return { fundingCategoryID: categoryID };
}

/** Removes the account's funding envelope; no transaction changes. */
async function unlinkFunding(accountID, source) {
  await transactionWrapper(async (connection) => {
    await lockAccount(accountID, connection);
    await tableUpdate(
      "portfolioAccount",
      { portfolioAccountID: accountID, fundingCategoryID: null },
      "portfolioAccountID",
      source,
      connection
    );
  });
  return { fundingCategoryID: null };
}

module.exports = { previewFunding, linkFunding, unlinkFunding };
