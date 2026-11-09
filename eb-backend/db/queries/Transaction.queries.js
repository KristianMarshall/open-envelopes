const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  tableDeleteMany,
} = require("../db");

const tableName = "transaction";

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
  deleteTransactions,
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
