const { querySql } = require("../db");

function getAccountsData() {
  return querySql("call getAccountReport(CURDATE())");
}

module.exports = {
  getAccountsData,
};
