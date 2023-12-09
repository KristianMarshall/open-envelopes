const { querySql } = require("../db");

function getAccountsData(monthDelta = 0) {
  return querySql(
    "call getAccountReport(CURDATE() - interval ? month)",
    monthDelta
  );
}

module.exports = {
  getAccountsData,
};
