const { querySql } = require("../db");

function getAccounts() {
  return querySql(`SELECT * FROM account;`);
}

function getAccountBalance() {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM BudgetTest.AccountBalance aB
                   JOIN AccountPendingBalance aPB
                   ON aB.accountID = aPB.accountID;`);
}

module.exports = {
  getAccounts,
  getAccountBalance,
};
