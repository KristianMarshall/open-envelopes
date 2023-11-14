const ApiError = require("../../utils/ApiError");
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

function createTransaction(transaction) {
  transaction.transactionDate = transaction.transactionDate.split("T")[0];
  return tableInsert(tableName, transaction);
}

function updateTransaction(transaction) {
  transaction.transactionDate = transaction.transactionDate.split("T")[0];
  return tableUpdate(tableName, transaction, "transactionID");
}

function deleteTransaction(id) {
  return tableDelete(tableName, "transactionID", id);
}

module.exports = {
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
};
