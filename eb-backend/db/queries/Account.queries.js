const transactionTable = require("./Transaction.queries");
const { followStartDate } = require("./StartingBalance.queries");
const ApiError = require("../../utils/ApiError");
const { toBoolean, parseISODate, localToday } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
} = require("../db");
const { DateTime } = require("luxon");

const accountTableName = "account";

// A date up to today. One day of slack, since the user's date can be ahead of
// the server's (UTC).
function pastDate(value, name) {
  const date = parseISODate(value, `${name} must be a date as yyyy-MM-dd.`);
  if (date > DateTime.now().plus({ days: 1 }).toISODate())
    throw new ApiError(400, `${name} can't be in the future.`);
  return date;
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

  // The date of the starting balance's transaction (default: today)
  if (body.startingDate !== undefined && body.startingDate !== null)
    account.startingDate = pastDate(body.startingDate, "startingDate");
  // The day the account was last compared with the bank; null: never
  if (body.accountCheckedDate !== undefined)
    account.accountCheckedDate =
      body.accountCheckedDate === null
        ? null
        : pastDate(body.accountCheckedDate, "accountCheckedDate");
  // The user's local date, the default date of a start transaction made now
  // (the server's clock is UTC); only read when one is made
  if (body.today !== undefined) account.today = localToday(body.today);
  return account;
}

// account names are unique (an ended account is renamed, see deleteAccount)
function nameTaken(error, accountName) {
  if (error.code !== "ER_DUP_ENTRY") return error;
  return new ApiError(400, `An account named "${accountName}" already exists.`);
}

// Throws a 400 when another account (ended ones included) has this name
async function assertNameFree(accountName, accountID, connection) {
  const [other] = await querySql(
    `SELECT accountID FROM ${accountTableName}
     WHERE accountName = ? AND accountID <> ?;`,
    [accountName, accountID ?? 0],
    connection
  );
  if (other)
    throw new ApiError(400, `An account named "${accountName}" already exists.`);
}

// The name an ended account gets, so its old one can be used again
async function endedAccountName(accountName, accountID, connection) {
  const base = accountName.slice(0, 200);
  for (let n = 1; ; n++) {
    const candidate = `${base} (deleted${n > 1 ? ` ${n}` : ""})`;
    const [other] = await querySql(
      `SELECT accountID FROM ${accountTableName}
       WHERE accountName = ? AND accountID <> ?;`,
      [candidate, accountID],
      connection
    );
    if (!other) return candidate;
  }
}

/**
 * Picks what a POST may set from a request body and validates it: the same
 * fields as a PATCH, plus an optional accountID (re-creating a deleted
 * account under its old ID). The name is required.
 */
function validateAccountPost(body) {
  if (!body || typeof body !== "object")
    throw new ApiError(400, "Invalid account.");
  if (body.accountName === undefined)
    throw new ApiError(400, "accountName is required.");
  const account = validateAccountPatch({
    ...body,
    accountID: body.accountID ?? 1,
  });
  if (body.accountID === undefined) delete account.accountID;
  return account;
}

function getAccounts(filterDeleted = false) {
  return querySql(`SELECT * FROM ${accountTableName}
  ${filterDeleted ? "WHERE endTransactionId IS NULL" : ""};`);
}

function getAccountBalance(filterHidden = false) {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          a.accountCheckedDate,
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM AccountBalance aB
                   JOIN AccountPendingBalance aPB
                      ON aB.accountID = aPB.accountID
                   JOIN account a
                      ON aB.accountID = a.accountID
                   ${filterHidden ? "WHERE aB.accountHidden = 0" : ""};`);
}

function getSettings() {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          a.accountInNetWorth,
                          a.accountCheckedDate,
                          aB.startTransactionID,
                          t.transactionAmt as startingBalance,
                          t.transactionDate as startingDate,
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

function createStartTransaction(
  balance,
  accountID,
  startingDate,
  triggeringSessionID,
  connection
) {
  if (!startingDate)
    throw new ApiError(
      400,
      "Send startingDate or today (the local date) with a starting balance."
    );
  return transactionTable.createTransaction(
    {
      transactionDate: startingDate,
      transactionAmt: balance,
      transactionMemo: `Starting balance`,
      accountID,
      categoryID: 1, //Available to Budget
    },
    triggeringSessionID,
    connection
  );
}

// Brings back an account that deleteAccount only ended (it had transactions):
// restores its name, clears its end and removes the "Account deleted"
// transaction that ended it
async function reactivateAccount(
  accountID,
  ended,
  accountName,
  triggeringSessionID,
  connection
) {
  // The name the client knew, else the ended name without its suffix
  const name =
    accountName ?? ended.accountName.replace(/ \(deleted( \d+)?\)$/, "");
  await assertNameFree(name, accountID, connection);
  const result = await tableUpdate(
    accountTableName,
    { accountID, accountName: name, endTransactionID: null },
    "accountID",
    triggeringSessionID,
    connection
  );
  await transactionTable.deleteTransaction(
    ended.endTransactionID,
    triggeringSessionID,
    connection
  );
  return { ...result, insertId: accountID };
}

// Inserts a new account (from validateAccountPost) on a transactionWrapper's
// connection, with its start transaction when it has a starting balance
async function insertAccount(validated, triggeringSessionID, connection) {
  const {
    startingBalance: balance,
    startingDate,
    today,
    ...account
  } = validated;
  await assertNameFree(account.accountName, undefined, connection);
  const insertResult = await tableInsert(
    accountTableName,
    account,
    triggeringSessionID,
    connection
  ).catch((error) => {
    throw nameTaken(error, account.accountName);
  });
  let startTransactionID = null;

  if (balance) {
    const startTransactionResult = await createStartTransaction(
      balance,
      insertResult.insertId,
      startingDate ?? today,
      triggeringSessionID,
      connection
    );
    startTransactionID = startTransactionResult.insertId;
    await tableUpdate(
      accountTableName,
      {
        accountID: insertResult.insertId,
        startTransactionID,
        // Older transactions are history (see StartingBalance.queries.js)
        accountBalanceDate: startingDate ?? today,
      },
      "accountID",
      triggeringSessionID,
      connection
    );
  }
  return { ...insertResult, startTransactionID };
}

/**
 * Creates an account. A given accountID re-creates a deleted account under its
 * old ID (undoing a delete), so transactions that reference it stay valid.
 */
async function createAccount(body, triggeringSessionID) {
  const account = validateAccountPost(body);

  let result;
  await transactionWrapper(async (connection) => {
    if (account.accountID !== undefined) {
      const [existing] = await querySql(
        `SELECT accountName, endTransactionID FROM ${accountTableName}
         WHERE accountID = ? FOR UPDATE;`,
        [account.accountID],
        connection
      );
      if (existing && !existing.endTransactionID)
        throw new ApiError(400, "An account with this ID exists.");
      if (existing) {
        result = await reactivateAccount(
          account.accountID,
          existing,
          account.accountName,
          triggeringSessionID,
          connection
        );
        return;
      }
    }
    result = await insertAccount(account, triggeringSessionID, connection);
  });
  return result;
}

/**
 * Marks an account as checked today, for someone who says what the bank has
 * in it (the assistant). Refused, with the difference, when that isn't the
 * app's balance without pending transactions.
 */
async function checkAccount({ accountID, bankBalance, today }, triggeringSessionID) {
  const account = (await getAccountBalance()).find(
    (row) => row.accountID === accountID
  );
  if (!account) throw new ApiError(404, "Account not found.");
  const cents = (amount) => Math.round(amount * 100);
  const difference = (cents(bankBalance) - cents(account.balance)) / 100;
  if (difference !== 0)
    throw new ApiError(
      400,
      `Not marked as checked: ${account.accountName} is ${account.balance.toFixed(2)} in the app without pending transactions and ${bankBalance.toFixed(2)} at the bank, a difference of ${difference.toFixed(2)}.`
    );
  return updateAccount({ accountID, accountCheckedDate: today }, triggeringSessionID);
}

// What the PATCH route calls: only whitelisted, validated fields get through
async function updateAccount(body, triggeringSessionID) {
  const account = validateAccountPatch(body);
  const balance = account.startingBalance;
  const startingDate = account.startingDate;
  const today = account.today;
  delete account.startingBalance;
  delete account.startingDate;
  delete account.today;
  let removeStartTransactionID;
  let startTransactionID;

  let result;
  await transactionWrapper(async (connection) => {
    // Checked first, so a name conflict changes nothing
    if (account.accountName !== undefined)
      await assertNameFree(account.accountName, account.accountID, connection);

    if (balance !== undefined || startingDate !== undefined) {
      // The client's row can be stale, so look the start transaction up
      const [current] = await querySql(
        `SELECT startTransactionID, accountBalanceDate FROM ${accountTableName}
         WHERE accountID = ? FOR UPDATE;`,
        [account.accountID],
        connection
      );
      startTransactionID = current?.startTransactionID;

      if (balance === 0) {
        // A balance of 0 removes the start transaction (what undoing the
        // first setting of a starting balance needs)
        if (startTransactionID) {
          account.startTransactionID = null;
          removeStartTransactionID = startTransactionID;
          startTransactionID = null;
        }
      } else if (startTransactionID) {
        if (startingDate !== undefined)
          await followStartDate(startTransactionID, startingDate, connection);
        await transactionTable.updateTransaction(
          {
            transactionID: startTransactionID,
            // tableUpdate can't take undefined: leave out what isn't sent
            ...(balance !== undefined && { transactionAmt: balance }),
            ...(startingDate !== undefined && {
              transactionDate: startingDate,
            }),
          },
          triggeringSessionID,
          connection
        );
      } else if (balance === undefined) {
        throw new ApiError(
          400,
          "This account has no starting balance; send startingBalance with startingDate."
        );
      } else {
        const startTransaction = await createStartTransaction(
          balance,
          account.accountID,
          startingDate ?? today,
          triggeringSessionID,
          connection
        );
        account.startTransactionID = startTransaction.insertId;
        // An undo that brings a starting balance back sends its date, which
        // history may have moved: the day it was entered is still known then
        if (startingDate === undefined || !current?.accountBalanceDate)
          account.accountBalanceDate = startingDate ?? today;
        startTransactionID = startTransaction.insertId;
      }
    }

    const accountName = account.accountName;
    // Only a starting balance change leaves no account columns to update
    const updateResult =
      Object.keys(account).length > 1
        ? await tableUpdate(
            accountTableName,
            account,
            "accountID",
            triggeringSessionID,
            connection
          ).catch((error) => {
            throw nameTaken(error, accountName);
          })
        : { affectedRows: 0 };
    if (removeStartTransactionID)
      await transactionTable.deleteTransaction(
        removeStartTransactionID,
        triggeringSessionID,
        connection
      );
    // Tells the caller the start transaction the account ended up with (when
    // known), so its row doesn't keep an ID that was removed or isn't set yet
    result = { ...updateResult, startTransactionID };
  });
  return result;
}

/**
 * Deletes an account. One that has no transactions apart from its start
 * transaction is removed for good. One with other transactions is only ended:
 * an "Account deleted" transaction takes its balance out of the budget and
 * the account's endTransactionID points to it. An ended account is renamed
 * "<name> (deleted)" so its name can be used again.
 *
 * @param {string} today - the user's local date, the date of the "Account
 * deleted" transaction; checked with `localToday` (400) only when one is made
 */
async function deleteAccount(id, today, triggeringSessionID) {
  if (!Number.isInteger(id) || id <= 0)
    throw new ApiError(400, "Invalid account ID.");

  let result;
  await transactionWrapper(async (connection) => {
    const [account] = await querySql(
      `SELECT accountName, startTransactionID, endTransactionID
       FROM ${accountTableName}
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
      const endDate = localToday(today);
      const [{ balance }] = await querySql(
        `SELECT balance FROM AccountPendingBalance WHERE accountID = ?;`,
        [id],
        connection
      );
      const endTransaction = await tableInsert(
        "transaction",
        {
          transactionDate: endDate,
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
        {
          accountID: id,
          // Free the name for a new account; undoing the delete restores it
          accountName: await endedAccountName(
            account.accountName,
            id,
            connection
          ),
          endTransactionID: endTransaction.insertId,
        },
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
  checkAccount,
  deleteAccount,
};
