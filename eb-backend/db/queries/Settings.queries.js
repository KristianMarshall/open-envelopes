const { querySql } = require("../db");

function getTimeOptions() {
  const query = `SELECT * FROM BudgetTest.timeOptions ORDER BY timeOpLength ASC;`;
  return querySql(query);
}

module.exports = {
  getTimeOptions,
};
