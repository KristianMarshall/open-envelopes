const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorth";

function getNetWorth() {
  return querySql(`SELECT * FROM ${tableName}`);
}

function createNetWorthTransaction(transaction) {
  return tableInsert(tableName, transaction);
}

function updateNetWorthTransaction(transaction) {
  return tableUpdate(tableName, transaction, "netWorthID");
}

function deleteNetWorthTransaction(id) {
  return tableDelete(tableName, "netWorthID", id);
}

module.exports = {
  getNetWorth,
  createNetWorthTransaction,
  updateNetWorthTransaction,
  deleteNetWorthTransaction,
};
