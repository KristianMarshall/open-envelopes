const transactionTable = require("./Transaction.queries");
const ApiError = require("../../utils/ApiError");
const { toBoolean } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
} = require("../db");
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

/**
 * Picks what a PATCH may change from a request body and validates it. The
 * start and end transaction are managed by the server, so a client can't set
 * them (any other field is dropped too).
 */
function validateAccountPatch(body) {
  if (!body || typeof body !== "object")
    throw new ApiError(400, "Invalid account.");
  if (!Number.isInteger(body.accountID) || body.accountID <= 0)
    throw new ApiError(400, "accountID must be a positive integer.");
  const account = { accountID: body.accountID };

  if (body.accountName !== undefined) {
    if (
      typeof body.accountName !== "string" ||
      body.accountName.trim() === "" ||
      body.accountName.length > 255
    )
      throw new ApiError(
        400,
        "accountName must be text of 1 to 255 characters."
      );
    account.accountName = body.accountName;
  }

  for (const field of ["accountHidden", "accountInNetWorth"]) {
    if (body[field] === undefined) continue;
    const value = toBoolean(body[field]);
    if (value === undefined)
      throw new ApiError(400, `${field} must be true or false.`);
    account[field] = value;
  }

  if (body.startingBalance !== undefined && body.startingBalance !== null) {
    if (
      typeof body.startingBalance !== "number" ||
      !Number.isFinite(body.startingBalance)
    )
      throw new ApiError(400, "startingBalance must be a number.");
    account.startingBalance = body.startingBalance;
  }
  return account;
}

// account names are unique, deleted accounts keep theirs
function nameTaken(error, accountName) {
  if (error.code !== "ER_DUP_ENTRY") return error;
  return new ApiError(
    400,
    `An account named "${accountName}" already exists (a deleted account keeps its name).`
  );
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
      transactionDate: DateTime.now().toISODate(),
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
  ).catch((error) => {
    throw nameTaken(error, account.accountName);
  });
  let startTransactionID = null;

  if (balance && balance !== 0) {
    const startTransactionResult = await createStartTransaction(
      balance,
      insertResult.insertId,
      triggeringSessionID
    );

    await applyAccountUpdate(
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

// What the PATCH route calls: only whitelisted, validated fields get through
function updateAccount(body, triggeringSessionID) {
  return applyAccountUpdate(validateAccountPatch(body), triggeringSessionID);
}

// Also used by the server itself, which may set the start and end transaction
async function applyAccountUpdate(account, triggeringSessionID) {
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

  const accountName = account.accountName;
  // Only a starting balance change leaves no account columns to update
  const result =
    Object.keys(account).length > 1
      ? await tableUpdate(
          accountTableName,
          account,
          "accountID",
          triggeringSessionID
        ).catch((error) => {
          throw nameTaken(error, accountName);
        })
      : { affectedRows: 0 };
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

/**
 * Deletes an account. One that has no transactions apart from its start
 * transaction is removed for good. One with other transactions is only ended:
 * an "Account deleted" transaction takes its balance out of the budget and
 * the account's endTransactionID points to it.
 */
async function deleteAccount(id, triggeringSessionID) {
  if (!Number.isInteger(id) || id <= 0)
    throw new ApiError(400, "Invalid account ID.");

  let result;
  await transactionWrapper(async (connection) => {
    const [account] = await querySql(
      `SELECT startTransactionID, endTransactionID FROM ${accountTableName}
       WHERE accountID = ? FOR UPDATE;`,
      [id],
      connection
    );
    if (!account || account.endTransactionID)
      throw new ApiError(404, "Account not found.");

    const [{ others }] = await querySql(
      `SELECT COUNT(*) AS others FROM transaction
       WHERE accountID = ? AND transactionID <> ?;`,
      [id, account.startTransactionID ?? 0],
      connection
    );

    if (Number(others) === 0) {
      if (account.startTransactionID) {
        await tableUpdate(
          accountTableName,
          { accountID: id, startTransactionID: null },
          "accountID",
          triggeringSessionID,
          connection
        );
        await tableDelete(
          "transaction",
          "transactionID",
          account.startTransactionID,
          triggeringSessionID,
          connection
        );
      }
      result = await tableDelete(
        accountTableName,
        "accountID",
        id,
        triggeringSessionID,
        connection
      );
    } else {
      const [{ balance }] = await querySql(
        `SELECT balance FROM AccountPendingBalance WHERE accountID = ?;`,
        [id],
        connection
      );
      const endTransaction = await tableInsert(
        "transaction",
        {
          transactionDate: DateTime.now().toISODate(),
          transactionAmt: -1 * balance,
          transactionMemo: `Account deleted`,
          accountID: id,
          categoryID: 1, //Available to Budget
        },
        triggeringSessionID,
        connection
      );
      result = await tableUpdate(
        accountTableName,
        { accountID: id, endTransactionID: endTransaction.insertId },
        "accountID",
        triggeringSessionID,
        connection
      );
    }
  });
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
