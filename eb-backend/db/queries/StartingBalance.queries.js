// Keeps an account's balance right when older transactions are added.
//
// An account remembers the day its balance was entered (accountBalanceDate).
// That balance already includes everything that happened before the day, so a
// transaction dated before it is history: when one is added, changed or
// deleted, by hand, by the assistant or by an import, the starting balance is
// corrected by as much the other way, and the account's balance stays as it
// was. The starting transaction dates back to the oldest one, so the balance
// is also right on every day in between.
//
// An account without a starting balance has no such day: its transactions
// simply add up.
const ApiError = require("../../utils/ApiError");
const { querySql, tableUpdate } = require("../db");

const cents = (amount) => Math.round(amount * 100) / 100;

// Each account's total and oldest date of the transactions before its day
function readHistory(accountIDs, connection) {
  return querySql(
    `SELECT a.accountID, a.accountName, a.accountBalanceDate, a.startTransactionID,
            s.transactionAmt AS startAmount,
            COALESCE(SUM(t.transactionAmt), 0) AS total,
            MIN(t.transactionDate) AS oldest
     FROM account a
     JOIN transaction s ON s.transactionID = a.startTransactionID
     LEFT JOIN transaction t
       ON t.accountID = a.accountID
       AND t.transactionID <> a.startTransactionID
       AND t.transactionDate < a.accountBalanceDate
     WHERE a.accountID IN (?) AND a.accountBalanceDate IS NOT NULL
     GROUP BY a.accountID, s.transactionID;`,
    [accountIDs],
    connection
  );
}

/**
 * Runs `change()`, which adds, changes or deletes transactions of these
 * accounts on the same connection, and corrects the accounts' starting
 * balances for the part of it that is history.
 *
 * @param {number[]} accountIDs
 * @param connection - A transactionWrapper's connection
 * @param {Function} change
 * @returns {Promise<{ accountID: number, accountName: string,
 *   amount: number, balanceDate: string }[]>} the starting balances that
 *   changed, and by how much
 */
async function keepBalances(accountIDs, connection, change) {
  if (accountIDs.length === 0) {
    await change();
    return [];
  }
  // One change of an account at a time, so the two reads below differ by this
  // change alone
  await querySql(
    "SELECT accountID FROM account WHERE accountID IN (?) FOR UPDATE;",
    [accountIDs],
    connection
  );
  const before = await readHistory(accountIDs, connection);
  await change();
  const after = await readHistory(accountIDs, connection);

  const corrections = [];
  for (const account of after) {
    const old = before.find((row) => row.accountID === account.accountID);
    const amount = cents(old.total - account.total);
    if (amount === 0 && old.oldest === account.oldest) continue;
    const startAmount = cents(account.startAmount + amount);
    if (Math.abs(startAmount) >= 1_000_000)
      throw new ApiError(
        400,
        `${account.accountName}'s starting balance would be too large.`
      );
    // Sent to every tab, the one that made the change too: it only knows the
    // transactions it sent
    await tableUpdate(
      "transaction",
      {
        transactionID: account.startTransactionID,
        transactionAmt: startAmount,
        transactionDate: account.oldest ?? account.accountBalanceDate,
      },
      "transactionID",
      undefined,
      connection
    );
    if (amount !== 0)
      corrections.push({
        accountID: account.accountID,
        accountName: account.accountName,
        amount,
        balanceDate: account.accountBalanceDate,
      });
  }
  return corrections;
}

/**
 * Call before a starting transaction is given another date by hand: the day
 * the balance was entered moves with it. Not once history has moved the
 * starting transaction back, when its date is no longer that day.
 */
function followStartDate(transactionID, date, connection) {
  return querySql(
    `UPDATE account a
     JOIN transaction s ON s.transactionID = a.startTransactionID
     SET a.accountBalanceDate = ?
     WHERE s.transactionID = ? AND s.transactionDate = a.accountBalanceDate;`,
    [date, transactionID],
    connection
  );
}

module.exports = { keepBalances, followStartDate };
