const { querySql } = require("../db");

function getTimeOptions() {
  const query = `SELECT * FROM timeOptions ORDER BY timeOpLength ASC;`;
  return querySql(query);
}

module.exports = {
  getTimeOptions,
};
