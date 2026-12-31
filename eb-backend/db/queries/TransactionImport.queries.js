// The CSV import: one bank file's transactions into one account, in one
// database transaction (docs/features/csv-import.md). The browser reads the
// file; this gets the rows, an envelope for each.
//
// Rows from before the account's balance was entered are history. The starting
// balance is corrected for them (StartingBalance.queries.js), and each
// envelope's are covered by one transfer a month from Available to Budget, so
// neither the account's nor the envelopes' balances today change.
const ApiError = require("../../utils/ApiError");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDeleteMany,
  transactionWrapper,
} = require("../db");
const { parseId, parseIdList } = require("../../utils/common");
const { matchTransactions, NEARBY_DAYS } = require("../../utils/matchTransactions");
const {
  pickColumns,
  id,
  date,
  amount,
  text,
  nullable,
} = require("../../utils/pickColumns");
const {
  transactionFromBody,
  insertTransactions,
  syncFundedNetWorth,
} = require("./Transaction.queries");
const { keepBalances } = require("./StartingBalance.queries");

const MAX_ROWS = 500;
const AVAILABLE_TO_BUDGET = 1;
const ACCOUNT_TRANSFER = 2;

const file = (value) => {
  const { shape, choices } = pickColumns(
    value,
    { shape: text(500, { allowEmpty: false }), choices: (choices) => choices },
    { required: ["shape", "choices"] }
  );
  const json = JSON.stringify(choices);
  if (typeof choices !== "object" || json.length > 2000)
    throw new ApiError(400, "Invalid file choices.");
  return { shape, choices: json };
};

const optionalIDs = (value) =>
  value?.length ? parseIdList(value, "Invalid transaction IDs.") : [];

const balance = (value) =>
  pickColumns(
    value,
    { amount: amount(8), date },
    { required: ["amount", "date"] }
  );

/**
 * Reads and checks an import's body: `{ accountID, rows, balance?, postedIDs?,
 * checkedDate?, file? }`.
 * A row is a transaction body without its account, with an optional
 * `vendorName` instead of a vendorID. `balance` is for an account that has no
 * starting balance: `{ amount, date }`, what was in it when `date` began.
 * `postedIDs` are the account's pending transactions that the file has too.
 * `checkedDate` is the file's last day, when the account ends on the balance the
 * bank had then: the import is also a check of the account.
 * `file` is what to remember: `{ shape, choices }`.
 */
function importFromBody(body) {
  const result = pickColumns(
    body,
    {
      accountID: id,
      balance: nullable(balance),
      checkedDate: nullable(date),
      file: nullable(file),
      postedIDs: optionalIDs,
      rows: (rows) => rows,
    },
    { required: ["accountID", "rows"] }
  );
  const { rows, accountID } = result;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_ROWS)
    throw new ApiError(400, `Send 1 to ${MAX_ROWS} transactions.`);
  return {
    ...result,
    rows: rows.map((row) => transactionFromBody({ ...row, accountID }, true)),
    vendorNames: rows.map((row) =>
      row.vendorName ? text(255)(row.vendorName, "vendorName").trim() : ""
    ),
  };
}

/**
 * The transfers that cover imported history: one per envelope and month, from
 * Available to Budget (into it when the month's refunds are more), dated on
 * its last transaction. Available to Budget needs none, and neither does
 * Account Transfer: the other account's file brings the other half.
 */
function coveringTransfers(rows, balanceDate) {
  const months = new Map();
  for (const { transactionDate, transactionAmt, categoryID } of rows) {
    if (!balanceDate || transactionDate >= balanceDate) continue;
    if ([AVAILABLE_TO_BUDGET, ACCOUNT_TRANSFER].includes(categoryID)) continue;
    const key = `${transactionDate.slice(0, 7)} ${categoryID}`;
    const month = months.get(key) ?? { categoryID, total: 0, last: "" };
    month.total += transactionAmt;
    if (transactionDate > month.last) month.last = transactionDate;
    months.set(key, month);
  }
  return [...months.values()]
    .map(({ categoryID, total, last }) => {
      const spent = total < 0;
      return {
        catTranDate: last,
        catTranAmt: Math.abs(Math.round(total * 100) / 100),
        fromCategoryID: spent ? AVAILABLE_TO_BUDGET : categoryID,
        toCategoryID: spent ? categoryID : AVAILABLE_TO_BUDGET,
        catTranMemo: "Imported history",
      };
    })
    .filter((transfer) => transfer.catTranAmt > 0);
}

// Gives an account its starting balance, what was in it when `date` began.
// Its transactions from before that are in it already, so they come off.
async function addStartingBalance(
  accountID,
  { amount, date },
  triggeringSessionID,
  connection
) {
  const [{ older }] = await querySql(
    `SELECT COALESCE(SUM(transactionAmt), 0) AS older FROM transaction
     WHERE accountID = ? AND transactionDate < ?;`,
    [accountID, date],
    connection
  );
  // To every tab, as its corrections are (see keepBalances)
  const { insertId } = await tableInsert(
    "transaction",
    {
      transactionDate: date,
      transactionAmt: Math.round((amount - older) * 100) / 100,
      transactionMemo: "Starting balance",
      accountID,
      categoryID: AVAILABLE_TO_BUDGET,
    },
    undefined,
    connection
  );
  await tableUpdate(
    "account",
    { accountID, startTransactionID: insertId, accountBalanceDate: date },
    "accountID",
    triggeringSessionID,
    connection
  );
  return insertId;
}

// Marks the account's transactions as posted (0) or pending (1) again, and
// returns the IDs it changed. To every tab: the own one doesn't know which.
async function setPending(accountID, ids, pending, connection) {
  if (ids.length === 0) return [];
  const rows = await querySql(
    `SELECT transactionID FROM transaction
     WHERE transactionID IN (?) AND accountID = ? AND transactionPending <> ?;`,
    [ids, accountID, pending],
    connection
  );
  for (const { transactionID } of rows)
    await tableUpdate(
      "transaction",
      { transactionID, transactionPending: pending },
      "transactionID",
      undefined,
      connection
    );
  return rows.map((row) => row.transactionID);
}

// Notes that the account matched the bank on `checkedDate`, unless it was
// checked on that day or later. Returns the date it had, or undefined when
// nothing changed.
async function saveChecked(account, checkedDate, triggeringSessionID, connection) {
  const { accountID, accountCheckedDate } = account;
  if (!checkedDate || (accountCheckedDate && accountCheckedDate >= checkedDate))
    return undefined;
  await tableUpdate(
    "account",
    { accountID, accountCheckedDate: checkedDate },
    "accountID",
    triggeringSessionID,
    connection
  );
  return accountCheckedDate;
}

/**
 * Imports the rows of `importFromBody`, all or nothing.
 *
 * @returns {Promise<{ transactions: object[], transferIDs: number[],
 *   startTransactionID: number|null, postedIDs: number[],
 *   checkedBefore: string|null|undefined, newVendors: string[] }>} the saved
 *   transactions, and what `undoImport` needs besides them
 *   (`startTransactionID` only when the import added it, `checkedBefore` only
 *   when it changed the account's last-checked date)
 */
async function importTransactions(
  { accountID, rows, vendorNames, balance, postedIDs = [], checkedDate, file },
  triggeringSessionID
) {
  let result;
  await transactionWrapper(async (connection) => {
    const [account] = await querySql(
      `SELECT accountID, startTransactionID, accountBalanceDate, accountCheckedDate
       FROM account
       WHERE accountID = ? AND endTransactionID IS NULL FOR UPDATE;`,
      [accountID],
      connection
    );
    if (!account) throw new ApiError(400, "This account no longer exists.");
    if (balance && account.startTransactionID)
      throw new ApiError(400, "This account already has a starting balance.");
    const startTransactionID = balance
      ? await addStartingBalance(
          accountID,
          balance,
          triggeringSessionID,
          connection
        )
      : null;

    let inserted;
    await keepBalances([accountID], connection, async () => {
      inserted = await insertTransactions(
        rows,
        vendorNames,
        triggeringSessionID,
        connection
      );
    });

    const transferIDs = [];
    for (const transfer of coveringTransfers(
      rows,
      balance?.date ?? account.accountBalanceDate
    )) {
      const { insertId } = await tableInsert(
        "categoryTransfer",
        transfer,
        triggeringSessionID,
        connection
      );
      transferIDs.push(insertId);
    }

    const posted = await setPending(accountID, postedIDs, 0, connection);
    const checkedBefore = await saveChecked(
      account,
      checkedDate,
      triggeringSessionID,
      connection
    );

    if (file)
      await querySql(
        `INSERT INTO importFile (accountID, importFileShape, importFileChoices)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE importFileChoices = VALUES(importFileChoices);`,
        [accountID, file.shape, file.choices],
        connection
      );

    const transactions = await querySql(
      `SELECT * FROM transaction WHERE transactionID IN (?)
       ORDER BY transactionDate DESC, transactionID DESC;`,
      [inserted.transactionIDs],
      connection
    );
    result = {
      transactions,
      transferIDs,
      startTransactionID,
      postedIDs: posted,
      checkedBefore,
      newVendors: inserted.newVendors,
    };
  });
  await syncFundedNetWorth(rows.map((row) => row.categoryID));
  return result;
}

/**
 * Takes an import back, all or nothing (400 when one of its rows is gone):
 * its transactions, its transfers and the starting balance it added, and what
 * it marked as posted is pending again, and the account has the last-checked
 * date it had. Vendors it added stay, and so does the
 * remembered file.
 */
async function undoImport(body, triggeringSessionID) {
  const accountID = parseId(body?.accountID);
  const ids = parseIdList(body.transactionIDs, "Invalid transaction IDs.");
  const transferIDs = optionalIDs(body.transferIDs);
  const postedIDs = optionalIDs(body.postedIDs);
  const startTransactionID = nullable(id)(
    body.startTransactionID ?? null,
    "startTransactionID"
  );
  const { checkedBefore } = pickColumns(
    { checkedBefore: body.checkedBefore },
    { checkedBefore: nullable(date) }
  );

  const envelopes = await querySql(
    "SELECT DISTINCT categoryID FROM transaction WHERE transactionID IN (?);",
    [ids]
  );
  await transactionWrapper(async (connection) => {
    await keepBalances([accountID], connection, async () => {
      // One of another account would leave that account's balance wrong
      const [{ others }] = await querySql(
        `SELECT COUNT(*) AS others FROM transaction
         WHERE transactionID IN (?) AND accountID <> ?;`,
        [ids, accountID],
        connection
      );
      if (others)
        throw new ApiError(400, "Some transactions are in another account now.");
      await tableDeleteMany(
        "transaction",
        "transactionID",
        ids,
        triggeringSessionID,
        "Transaction not found.",
        connection
      );
    });
    await setPending(accountID, postedIDs, 1, connection);
    if (checkedBefore !== undefined)
      await tableUpdate(
        "account",
        { accountID, accountCheckedDate: checkedBefore },
        "accountID",
        triggeringSessionID,
        connection
      );
    if (transferIDs.length)
      await tableDeleteMany(
        "categoryTransfer",
        "catTranID",
        transferIDs,
        triggeringSessionID,
        "Category Transfer not found.",
        connection
      );
    if (startTransactionID) {
      const { affectedRows } = await querySql(
        `UPDATE account SET startTransactionID = NULL, accountBalanceDate = NULL
         WHERE accountID = ? AND startTransactionID = ?;`,
        [accountID, startTransactionID],
        connection
      );
      if (!affectedRows)
        throw new ApiError(400, "The starting balance has changed since.");
      await tableDeleteMany(
        "transaction",
        "transactionID",
        [startTransactionID],
        undefined,
        "Transaction not found.",
        connection
      );
    }
  });
  await syncFundedNetWorth(envelopes.map((row) => row.categoryID));
  return { affectedRows: ids.length };
}

/**
 * Which of a statement's rows (`{ date, amount, memo?, vendorName? }`) the
 * account may have already, one answer per row (see matchTransactions). Its
 * starting balance isn't one of them.
 */
async function matchExisting(accountID, rows) {
  const transactions = await querySql(
    `SELECT t.transactionID, t.transactionDate, t.transactionAmt,
            t.transactionMemo, t.transactionPending, v.vendorName
     FROM transaction t
     JOIN account a ON a.accountID = t.accountID
     LEFT JOIN vendor v ON v.vendorID = t.vendorID
     WHERE t.accountID = ? AND t.transactionAmt IN (?)
       AND NOT (t.transactionID <=> a.startTransactionID)
       AND t.transactionDate BETWEEN ? - INTERVAL ? DAY AND ? + INTERVAL ? DAY;`,
    [
      accountID,
      rows.map((row) => row.amount),
      rows.map((row) => row.date).sort()[0],
      NEARBY_DAYS,
      rows.map((row) => row.date).sort().at(-1),
      NEARBY_DAYS,
    ]
  );
  return matchTransactions(rows, transactions);
}

/** What earlier imports into open accounts remembered of their files. */
async function getImportFiles() {
  const files = await querySql(
    `SELECT f.accountID, f.importFileShape AS shape, f.importFileChoices AS choices
     FROM importFile f
     JOIN account a ON a.accountID = f.accountID
     WHERE a.endTransactionID IS NULL;`
  );
  return files.map((row) => ({ ...row, choices: JSON.parse(row.choices) }));
}

module.exports = {
  MAX_ROWS,
  importFromBody,
  coveringTransfers,
  importTransactions,
  undoImport,
  matchExisting,
  getImportFiles,
};
