const transactionTable = require("./Transaction.queries");
const ApiError = require("../../utils/ApiError");
const { toBoolean } = require("../../utils/common");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");
const { DateTime } = require("luxon");

const accountTableName = "account";

// accountInNetWorth switches whether the account counts towards net worth
function validateAccountInNetWorth(account) {
  if (account.accountInNetWorth === undefined) return;
  const inNetWorth = toBoolean(account.accountInNetWorth);
  if (inNetWorth === undefined)
    throw new ApiError(400, "accountInNetWorth must be true or false.");
  account.accountInNetWorth = inNetWorth;
}

function getAccounts(filterDeleted = false) {
  return querySql(`SELECT * FROM ${accountTableName}
  ${filterDeleted ? "WHERE endTransactionId IS NULL" : ""};`);
}

function getAccountBalance(filterHidden = false) {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM AccountBalance aB
                   JOIN AccountPendingBalance aPB
                   ON aB.accountID = aPB.accountID
                   ${filterHidden ? "WHERE aB.accountHidden = 0" : ""};`);
}

function getSettings() {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          a.accountInNetWorth,
                          aB.startTransactionID,
                          t.transactionAmt as startingBalance,
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM AccountBalance aB
                   JOIN AccountPendingBalance aPB
                      ON aB.accountID = aPB.accountID
                   JOIN account a
                      ON aB.accountID = a.accountID
                   LEFT JOIN transaction t
                      ON aB.startTransactionID = t.transactionID;`);
}

function createStartTransaction(balance, accountID, triggeringSessionID) {
  return transactionTable.createTransaction(
    {
      transactionDate: DateTime.now().toISO(),
      transactionAmt: balance,
      transactionMemo: `Starting balance`,
      accountID,
      categoryID: 1, //Available to Budget
    },
    triggeringSessionID
  );
}

// Brings back an account that deleteAccount only ended (it had transactions):
// clears its end and removes the "Account deleted" transaction that ended it
async function reactivateAccount(
  accountID,
  endTransactionID,
  triggeringSessionID
) {
  const result = await tableUpdate(
    accountTableName,
    { accountID, endTransactionID: null },
    "accountID",
    triggeringSessionID
  );
  await transactionTable.deleteTransaction(
    endTransactionID,
    triggeringSessionID
  );
  return { ...result, insertId: accountID };
}

/**
 * Creates an account. A given accountID re-creates a deleted account under its
 * old ID (undoing a delete), so transactions that reference it stay valid.
 */
async function createAccount(account, triggeringSessionID) {
  validateAccountInNetWorth(account);
  if (account.accountID !== undefined) {
    if (!Number.isInteger(account.accountID) || account.accountID <= 0)
      throw new ApiError(400, "accountID must be a positive integer.");
    const [existing] = await querySql(
      `SELECT endTransactionID FROM ${accountTableName} WHERE accountID = ?;`,
      [account.accountID]
    );
    if (existing && !existing.endTransactionID)
      throw new ApiError(400, "An account with this ID exists.");
    if (existing)
      return reactivateAccount(
        account.accountID,
        existing.endTransactionID,
        triggeringSessionID
      );
  }
  //TODO surround with transaction
  const balance = account.startingBalance;
  delete account.startingBalance;
  let insertResult = await tableInsert(
    accountTableName,
    account,
    triggeringSessionID
  );
  let startTransactionID = null;

  if (balance && balance !== 0) {
    const startTransactionResult = await createStartTransaction(
      balance,
      insertResult.insertId,
      triggeringSessionID
    );

    await updateAccount(
      {
        accountID: insertResult.insertId,
        startingBalance: balance,
        startTransactionID: startTransactionResult.insertId,
      },
      triggeringSessionID
    );
    startTransactionID = startTransactionResult.insertId;
  }

  return { ...insertResult, startTransactionID };
}

async function updateAccount(account, triggeringSessionID) {
  validateAccountInNetWorth(account);
  const balance = account.startingBalance;
  delete account.startingBalance;
  let removeStartTransactionID;
  let startTransactionID = account.startTransactionID;

  if (balance !== undefined && balance !== null) {
    if (!startTransactionID) {
      // The client's row can be stale, so look the start transaction up
      const [current] = await querySql(
        `SELECT startTransactionID FROM ${accountTableName} WHERE accountID = ?;`,
        [account.accountID]
      );
      startTransactionID = current?.startTransactionID;
    }

    if (balance !== 0) {
      if (startTransactionID) {
        await transactionTable.updateTransaction(
          {
            transactionID: startTransactionID,
            transactionAmt: balance,
          },
          triggeringSessionID
        );
      } else {
        const startTransaction = await createStartTransaction(
          balance,
          account.accountID,
          triggeringSessionID
        );
        account.startTransactionID = startTransaction.insertId;
        startTransactionID = startTransaction.insertId;
      }
    } else if (startTransactionID) {
      // A balance of 0 removes the start transaction (what undoing the
      // first setting of a starting balance needs)
      account.startTransactionID = null;
      removeStartTransactionID = startTransactionID;
      startTransactionID = null;
    }
  }

  const result = await tableUpdate(
    accountTableName,
    account,
    "accountID",
    triggeringSessionID
  );
  if (removeStartTransactionID)
    await transactionTable.deleteTransaction(
      removeStartTransactionID,
      triggeringSessionID
    );
  // Tells the caller the start transaction the account ended up with (when
  // known), so its row doesn't keep an ID that was removed or isn't set yet
  return {
    ...result,
    startTransactionID,
  };
}

async function deleteAccount(id, triggeringSessionID) {
  let result;
  try {
    result = await tableDelete(
      accountTableName,
      "accountID",
      id,
      triggeringSessionID
    );
  } catch (error) {
    // if the account is referenced by a transaction other then the start transaction, set the account end transaction to remove the balance from the budget
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      //TODO replace with get account by id
      const accounts = await getSettings();
      const account = accounts.find((account) => account.accountID === id);

      const accountTransactions = await querySql(
        `SELECT * FROM transaction 
         WHERE accountID = ?
         LIMIT 2;`,
        [id]
      );

      //if there are more then 1 transactions, create an end transaction and update the account
      if (accountTransactions.length > 1) {
        const endTransaction = await transactionTable.createTransaction(
          {
            transactionDate: DateTime.now().toISO(),
            transactionAmt: -1 * account.pendingBalance,
            transactionMemo: `Account deleted`,
            accountID: id,
            categoryID: 1, //Available to Budget
          },
          triggeringSessionID
        );

        result = await updateAccount(
          {
            accountID: id,
            endTransactionID: endTransaction.insertId,
          },
          triggeringSessionID
        );
        //if the only transaction is the start transaction delete it and try deleting the account again
      } else if (
        accountTransactions[0].transactionID === account.startTransactionID
      ) {
        await updateAccount(
          {
            accountID: id,
            startTransactionID: null,
          },
          triggeringSessionID
        );

        await transactionTable.deleteTransaction(
          accountTransactions[0].transactionID,
          triggeringSessionID
        );

        result = await deleteAccount(id);
      }
    } else throw error;
  }
  return result;
}

module.exports = {
  getAccounts,
  getAccountBalance,
  getSettings,
  createAccount,
  updateAccount,
  deleteAccount,
};
