const { querySql } = require("../db");

function getAccountActivityReport(monthDelta = 0) {
  return querySql("SELECT * FROM AccountActivityReport");
}

module.exports = {
  getAccountActivityReport,
};
