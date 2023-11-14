const { querySql } = require("../db");

function getCategories() {
  return querySql(`SELECT * FROM category;`);
}

function getCategoryGroups() {
  return querySql(`SELECT * FROM catGroup;`);
}

module.exports = {
  getCategories,
  getCategoryGroups,
};
