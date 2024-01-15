const transactionTable = require("./Transaction.queries");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const accountTableName = "account";

function getAccounts() {
  return querySql(`SELECT * FROM ${accountTableName};`);
}

function getAccountBalance() {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM AccountBalance aB
                   JOIN AccountPendingBalance aPB
                   ON aB.accountID = aPB.accountID;`);
}

function createAccount(account) {
  //TODO: starting balance transaction
  return tableInsert(accountTableName, account);
}

function updateAccount(account) {
  return tableUpdate(accountTableName, account, "accountID");
}

async function deleteAccount(id) {
  let result;
  try {
    result = await tableDelete(accountTableName, "accountID", id);
  } catch (error) {
    // if the account is referenced by a transaction, set the account as deleted and remove the balance from the budget
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      const accounts = await getAccountBalance();
      const account = accounts.find((account) => account.accountID === id);

      await transactionTable.createTransaction({
        transactionDate: new Date().toISOString().split("T")[0],
        transactionAmt: -1 * account.pendingBalance,
        transactionMemo: `Balance moved to delete account`,
        accountID: id,
        categoryID: 1, //Available to Budget
      });

      result = await updateAccount({
        accountID: id,
        accountDeleted: true,
      });
    } else throw error;
  }
  return result;
}

module.exports = {
  getAccounts,
  getAccountBalance,
  createAccount,
  updateAccount,
  deleteAccount,
};
