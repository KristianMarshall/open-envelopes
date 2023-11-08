const { querySql } = require("../db");

function getAccounts() {
  return querySql(`SELECT * FROM account;`);
}

module.exports = {
  getAccounts,
};
