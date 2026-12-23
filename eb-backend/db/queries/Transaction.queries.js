const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { parseId, parseISODate } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  tableDeleteMany,
  transactionWrapper,
} = require("../db");
const { vendorIDsByName } = require("./Vendor.queries");
const { keepBalances, followStartDate } = require("./StartingBalance.queries");
const { syncLinked } = require("./PortfolioNetWorth.queries");
const {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  nullable,
} = require("../../utils/pickColumns");

const tableName = "transaction";

// What a client may set (see pickColumns); anything else in a body is dropped
const columns = {
  transactionID: id,
  transactionDate: date,
  transactionAmt: amount(8),
  categoryID: id,
  accountID: id,
  vendorID: nullable(id),
  transactionMemo: nullable(text(255)),
  transactionPending: flag,
};

/**
 * Reads a transaction from a request body. A new one needs its date, amount,
 * envelope and account, and may carry its old transactionID (undoing a
 * delete); an update needs its transactionID.
 */
const transactionFromBody = (body, isNew) =>
  pickColumns(body, columns, {
    required: isNew
      ? ["transactionDate", "transactionAmt", "categoryID", "accountID"]
      : ["transactionID"],
  });

function getTransactions(page, take) {
  let values;
  let limit = "";
  if (page !== undefined || take !== undefined) {
    // page counts from 0; a negative one made a bad LIMIT (a 500)
    const valid =
      Number.isInteger(page) && page >= 0 && Number.isInteger(take) && take > 0;
    if (valid) {
      limit = "LIMIT ?, ?";
      values = [page * take, take];
    } else {
      throw new ApiError(400, "Invalid page or take value.");
    }
  }

  const query = `SELECT * FROM ${tableName} 
                ORDER BY transactionDate DESC, transactionID DESC
                ${limit};`;

  return querySql(query, values);
}

// The WHERE clause for the assistant's read tools. Every value is a `?`
// placeholder; the column names are fixed here, never taken from the filters.
function transactionFilters(filters) {
  const where = [];
  const values = [];
  const add = (sql, value) => {
    where.push(sql);
    values.push(value);
  };
  if (filters.from !== undefined)
    add("t.transactionDate >= ?", parseISODate(filters.from));
  if (filters.to !== undefined)
    add("t.transactionDate <= ?", parseISODate(filters.to));
  if (filters.accountID !== undefined)
    add("t.accountID = ?", parseId(filters.accountID));
  if (filters.categoryID !== undefined)
    add("t.categoryID = ?", parseId(filters.categoryID));
  if (filters.vendorID !== undefined)
    add("t.vendorID = ?", parseId(filters.vendorID));
  if (filters.minAmount !== undefined)
    add("t.transactionAmt >= ?", filters.minAmount);
  if (filters.maxAmount !== undefined)
    add("t.transactionAmt <= ?", filters.maxAmount);
  if (filters.text) {
    const like = `%${filters.text.replace(/[\\%_]/g, "\\$&")}%`;
    where.push("(t.transactionMemo LIKE ? OR v.vendorName LIKE ?)");
    values.push(like, like);
  }
  return { where: where.length ? `WHERE ${where.join(" AND ")}` : "", values };
}

const transactionJoins = `FROM transaction t
  JOIN account a ON a.accountID = t.accountID
  JOIN category c ON c.categoryID = t.categoryID
  LEFT JOIN vendor v ON v.vendorID = t.vendorID`;

/**
 * Finds transactions for the assistant: newest first, at most `limit` rows
 * (default 50, max 200), with names instead of IDs. `matched` and `total`
 * cover every match, not just the rows returned.
 */
async function findTransactions(filters = {}) {
  const limit = filters.limit ?? 50;
  if (!Number.isInteger(limit) || limit < 1 || limit > 200)
    throw new ApiError(400, "limit must be a whole number from 1 to 200.");
  const { where, values } = transactionFilters(filters);
  const [rows, [summary]] = await Promise.all([
    querySql(
      `SELECT t.transactionID, t.transactionDate AS date, t.transactionAmt AS amount,
              a.accountName AS account, c.categoryName AS envelope,
              v.vendorName AS vendor, t.transactionMemo AS memo,
              t.transactionPending AS pending
       ${transactionJoins} ${where}
       ORDER BY t.transactionDate DESC, t.transactionID DESC
       LIMIT ?;`,
      [...values, limit]
    ),
    querySql(
      `SELECT COUNT(*) AS matched, COALESCE(SUM(t.transactionAmt), 0) AS total
       ${transactionJoins} ${where};`,
      values
    ),
  ]);
  return {
    rows: rows.map((row) => ({ ...row, pending: Boolean(row.pending) })),
    matched: summary.matched,
    total: summary.total,
  };
}

// What each way of grouping a summary reads; fixed SQL, chosen by name
const summaryGroups = {
  envelope: { id: "c.categoryID", name: "c.categoryName" },
  vendor: { id: "v.vendorID", name: "COALESCE(v.vendorName, '(no vendor)')" },
  account: { id: "a.accountID", name: "a.accountName" },
  month: { id: "NULL", name: "DATE_FORMAT(t.transactionDate, '%Y-%m')" },
};

/**
 * Sums and counts transactions per envelope, vendor, account or month within
 * the filters. Like the reports it leaves out Account Transfer transactions
 * and accounts' opening and closing balances. Per month the result is oldest
 * first, otherwise the lowest total (most spent) first.
 */
async function summarizeTransactions({ groupBy, ...filters }) {
  const group = summaryGroups[groupBy];
  if (!group) throw new ApiError(400, "Invalid groupBy.");
  const { where, values } = transactionFilters(filters);
  const rows = await querySql(
    `SELECT ${group.id} AS id, ${group.name} AS name,
            SUM(t.transactionAmt) AS total, COUNT(*) AS count
     ${transactionJoins}
     ${where || "WHERE 1 = 1"}
       AND t.categoryID <> 2
       AND (t.transactionID <> a.startTransactionID OR a.startTransactionID IS NULL)
       AND (t.transactionID <> a.endTransactionID OR a.endTransactionID IS NULL)
     GROUP BY id, name
     ORDER BY ${groupBy === "month" ? "name" : "total, name"};`,
    values
  );
  return groupBy === "month"
    ? rows.map(({ name, total, count }) => ({ name, total, count }))
    : rows;
}

/**
 * The envelopes and accounts the transactions are in, read before a change
 * moves them.
 */
async function placesOf(ids) {
  const rows = await querySql(
    `SELECT DISTINCT categoryID, accountID FROM ${tableName}
     WHERE transactionID IN (?);`,
    [ids]
  );
  return {
    envelopes: rows.map((row) => row.categoryID),
    accounts: rows.map((row) => row.accountID),
  };
}

/**
 * After a committed change to transactions in these envelopes (before or
 * after it): when one funds an investment account, that account's value
 * changed, so the linked Net Worth entries are brought up to date. A failure
 * is logged and doesn't fail the budget save; opening Net Worth syncs again.
 */
async function syncFundedNetWorth(categoryIDs) {
  if (!categoryIDs.length) return;
  try {
    const [funded] = await querySql(
      "SELECT 1 FROM portfolioAccount WHERE fundingCategoryID IN (?) LIMIT 1;",
      [categoryIDs]
    );
    if (funded) await syncLinked(DateTime.now().toISODate());
  } catch (error) {
    console.error("Net Worth sync after a transaction change failed:", error);
  }
}

// The three changes of one transaction below keep an account's balance when the
// transaction is from before the balance was entered (see
// StartingBalance.queries.js); their result's `corrections` says which
// starting balances they corrected. A call given an outer `connection` is part
// of a bigger change: it isn't committed yet, so it doesn't sync, and its
// caller keeps the balances.
async function createTransaction(transaction, triggeringSessionID, connection) {
  const insert = (connection) =>
    tableInsert(tableName, transaction, triggeringSessionID, connection);
  if (connection) return insert(connection);

  const result = await inOneChange([transaction.accountID], insert);
  await syncFundedNetWorth([transaction.categoryID]);
  return result;
}

async function updateTransaction(transaction, triggeringSessionID, connection) {
  const transactionID = parseId(
    transaction?.transactionID,
    "Invalid transaction ID provided."
  );
  const { transactionDate, accountID, categoryID } = transaction;
  const update = (connection) =>
    tableUpdate(
      tableName,
      transaction,
      "transactionID",
      triggeringSessionID,
      connection
    );
  if (connection) return update(connection);

  const { envelopes, accounts } = await placesOf([transactionID]);
  if (accountID) accounts.push(accountID);
  const result = await inOneChange(accounts, update, async (connection) => {
    if (transactionDate)
      await followStartDate(transactionID, transactionDate, connection);
  });
  if (categoryID) envelopes.push(categoryID);
  await syncFundedNetWorth(envelopes);
  return result;
}

async function deleteTransaction(id, triggeringSessionID, connection) {
  const remove = (connection) =>
    tableDelete(
      tableName,
      "transactionID",
      id,
      triggeringSessionID,
      connection
    );
  if (connection) return remove(connection);

  const { envelopes, accounts } = await placesOf([id]);
  const result = await inOneChange(accounts, remove);
  await syncFundedNetWorth(envelopes);
  return result;
}

/**
 * Deletes several transactions in one database transaction: all or nothing
 * (400 if one doesn't exist).
 *
 * @param {number[]} ids - Validated IDs (see parseIdList)
 * @param {string} triggeringSessionID
 */
async function deleteTransactions(ids, triggeringSessionID) {
  const { envelopes, accounts } = await placesOf(ids);
  const result = await inOneChange(accounts, (connection) =>
    tableDeleteMany(
      tableName,
      "transactionID",
      ids,
      triggeringSessionID,
      "Transaction not found.",
      connection
    )
  );
  await syncFundedNetWorth(envelopes);
  return result;
}

// Runs `change(connection)` in a database transaction that keeps the accounts'
// balances, and adds the corrections to its result. `prepare(connection)` runs
// first, for what mustn't correct anything.
async function inOneChange(accountIDs, change, prepare) {
  let result;
  await transactionWrapper(async (connection) => {
    await prepare?.(connection);
    const corrections = await keepBalances(accountIDs, connection, async () => {
      result = await change(connection);
    });
    result = { ...result, corrections };
  });
  return result;
}

/**
 * Inserts checked transactions on a transactionWrapper's connection, giving
 * each the vendor of its name in `vendorNames` ("" for none; a missing vendor
 * is created).
 *
 * @returns {Promise<{ transactionIDs: number[], newVendors: string[] }>}
 */
async function insertTransactions(
  transactions,
  vendorNames,
  triggeringSessionID,
  connection
) {
  const { ids, newVendors } = await vendorIDsByName(
    vendorNames.filter(Boolean),
    triggeringSessionID,
    connection
  );
  const transactionIDs = [];
  for (const [index, transaction] of transactions.entries()) {
    if (vendorNames[index])
      transaction.vendorID = ids.get(vendorNames[index].toLowerCase());
    const result = await createTransaction(
      transaction,
      triggeringSessionID,
      connection
    );
    transactionIDs.push(result.insertId);
  }
  return { transactionIDs, newVendors };
}

const MAX_IMPORT = 100;

/**
 * Adds several transactions in one database transaction: all or nothing. Each
 * row is a transaction body (see transactionFromBody) that may also carry a
 * `vendorName` instead of a vendorID: it is matched to a vendor
 * case-insensitively, and a missing vendor is created.
 *
 * @param {Object[]} rows - 1 to 100 rows
 * @returns {Promise<{ transactionIDs: number[], newVendors: string[],
 *   corrections: object[] }>} `corrections` as from keepBalances
 */
async function createTransactions(rows, triggeringSessionID) {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_IMPORT)
    throw new ApiError(400, `Send 1 to ${MAX_IMPORT} transactions.`);
  // Everything is checked before anything is written
  const transactions = rows.map((row) => transactionFromBody(row, true));
  const names = rows.map((row) => row.vendorName?.trim() ?? "");

  let result;
  await transactionWrapper(async (connection) => {
    const accountIDs = transactions.map((row) => row.accountID);
    const corrections = await keepBalances(accountIDs, connection, async () => {
      result = await insertTransactions(
        transactions,
        names,
        triggeringSessionID,
        connection
      );
    });
    result.corrections = corrections;
  });
  await syncFundedNetWorth(transactions.map((row) => row.categoryID));
  return result;
}

module.exports = {
  createTransactions,
  insertTransactions,
  syncFundedNetWorth,
  transactionFromBody,
  deleteTransactions,
  getTransactions,
  findTransactions,
  summarizeTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
