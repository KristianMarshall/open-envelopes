const transactionTable = require("./Transaction.queries");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");
const { DateTime } = require("luxon");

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

async function createAccount(account) {
  //TODO surround with transaction
  const balance = account.startingBalance;
  delete account.startingBalance;
  let result = await tableInsert(accountTableName, account);

  const startTransaction = await transactionTable.createTransaction({
    transactionDate: DateTime.now().toISO(),
    transactionAmt: balance,
    transactionMemo: `Starting balance`,
    accountID: result.insertId,
    categoryID: 1, //Available to Budget
  });

  result = await updateAccount({
    accountID: result.insertId,
    startTransactionID: startTransaction.insertId,
  });

  return result;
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

      const endTransaction = await transactionTable.createTransaction({
        transactionDate: DateTime.now().toISO(),
        transactionAmt: -1 * account.pendingBalance,
        transactionMemo: `Balance moved to delete account`,
        accountID: id,
        categoryID: 1, //Available to Budget
      });

      result = await updateAccount({
        accountID: id,
        endTransactionID: endTransaction.insertId,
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
