const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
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
 * Deletes several transactions in one database transaction: all or nothing.
 * Their delete events are sent after the commit, one per row. If an ID doesn't
 * exist nothing is deleted.
 *
 * @param {number[]} ids - Validated IDs (see parseIdList)
 * @param {string} triggeringSessionID
 * @returns {Promise<{affectedRows: number}>}
 * @throws {ApiError} 400 when one of the transactions doesn't exist
 */
async function deleteTransactions(ids, triggeringSessionID) {
  let affectedRows = 0;
  await transactionWrapper(async (connection) => {
    for (const id of ids) {
      const result = await deleteTransaction(id, triggeringSessionID, connection);
      if (result.affectedRows === 0)
        throw new ApiError(400, "Transaction not found.");
      affectedRows += result.affectedRows;
    }
  });
  return { affectedRows };
}

module.exports = {
  deleteTransactions,
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
