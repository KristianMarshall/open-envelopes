const { querySql, tableInsert, tableUpdate } = require("../db");

const categoryTableName = "category";
const categoryGroupTableName = "catGroup";

function getCategories() {
  return querySql(`SELECT * FROM ${categoryTableName};`);
}

function createCategory(category) {
  return tableInsert(categoryTableName, category);
}

function updateCategory(category) {
  return tableUpdate(categoryTableName, category, "categoryID");
}

function getCategoryGroups() {
  return querySql(`SELECT * FROM ${categoryGroupTableName};`);
}

module.exports = {
  getCategories,
  getCategoryGroups,
  createCategory,
  updateCategory,
};
