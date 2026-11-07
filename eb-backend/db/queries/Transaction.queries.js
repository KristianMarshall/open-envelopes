const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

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

function createTransaction(transaction, triggeringSessionID) {
  return tableInsert(tableName, transaction, triggeringSessionID);
}

function updateTransaction(transaction, triggeringSessionID) {
  parseId(transaction?.transactionID, "Invalid transaction ID provided.");
  return tableUpdate(
    tableName,
    transaction,
    "transactionID",
    triggeringSessionID
  );
}

function deleteTransaction(id, triggeringSessionID) {
  return tableDelete(tableName, "transactionID", id, triggeringSessionID);
}

module.exports = {
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
