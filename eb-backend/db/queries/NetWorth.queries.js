const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorth";

function getNetWorth() {
  return querySql(`SELECT * FROM ${tableName}`);
}

function createNetWorthTransaction(transaction, triggeringSessionID) {
  return tableInsert(tableName, transaction, triggeringSessionID);
}

function updateNetWorthTransaction(transaction, triggeringSessionID) {
  return tableUpdate(tableName, transaction, "netWorthID", triggeringSessionID);
}

function deleteNetWorthTransaction(id, triggeringSessionID) {
  return tableDelete(tableName, "netWorthID", id, triggeringSessionID);
}

module.exports = {
  getNetWorth,
  createNetWorthTransaction,
  updateNetWorthTransaction,
  deleteNetWorthTransaction,
};
