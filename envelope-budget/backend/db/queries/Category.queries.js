const { querySql } = require("../db");

function getCategories() {
  return querySql(`SELECT * FROM category;`);
}

module.exports = {
  getCategories,
};
