const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorthCategory";

function getNetWorthCategory() {
  return querySql(`SELECT * FROM ${tableName}`);
}

function createNetWorthCategory(transaction) {
  return tableInsert(tableName, transaction);
}

function updateNetWorthCategory(transaction) {
  return tableUpdate(tableName, transaction, "netWorthCatID");
}

function deleteNetWorthCategory(id) {
  return tableDelete(tableName, "netWorthCatID", id);
}

module.exports = {
  getNetWorthCategory,
  createNetWorthCategory,
  updateNetWorthCategory,
  deleteNetWorthCategory,
};
