const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  tableDeleteMany,
} = require("../db");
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
    if (!isNaN(page) && !isNaN(take)) {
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

function createTransaction(transaction, triggeringSessionID, connection) {
  return tableInsert(tableName, transaction, triggeringSessionID, connection);
}

function updateTransaction(transaction, triggeringSessionID, connection) {
  parseId(transaction?.transactionID, "Invalid transaction ID provided.");
  return tableUpdate(
    tableName,
    transaction,
    "transactionID",
    triggeringSessionID,
    connection
  );
}

function deleteTransaction(id, triggeringSessionID, connection) {
  return tableDelete(
    tableName,
    "transactionID",
    id,
    triggeringSessionID,
    connection
  );
}

/**
 * Deletes several transactions in one database transaction: all or nothing
 * (400 if one doesn't exist).
 *
 * @param {number[]} ids - Validated IDs (see parseIdList)
 * @param {string} triggeringSessionID
 */
function deleteTransactions(ids, triggeringSessionID) {
  return tableDeleteMany(
    tableName,
    "transactionID",
    ids,
    triggeringSessionID,
    "Transaction not found."
  );
}

module.exports = {
  transactionFromBody,
  deleteTransactions,
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
