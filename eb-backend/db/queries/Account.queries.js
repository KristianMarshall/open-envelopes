const transactionTable = require("./Transaction.queries");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");
const { DateTime } = require("luxon");

const accountTableName = "account";

function getAccounts(filterDeleted = false) {
  return querySql(`SELECT * FROM ${accountTableName}
  ${filterDeleted ? "WHERE endTransactionId IS NULL" : ""};`);
}

function getAccountBalance(filterHidden = false) {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM AccountBalance aB
                   JOIN AccountPendingBalance aPB
                   ON aB.accountID = aPB.accountID
                   ${filterHidden ? "WHERE aB.accountHidden = 0" : ""};`);
}

function getSettings() {
  return querySql(`SELECT aB.accountID, 
                          aB.accountName, 
                          aB.accountHidden,
                          aB.startTransactionID,
                          t.transactionAmt as startingBalance,
                          aB.balance as balance, 
                          aPB.balance as pendingBalance 
                   FROM AccountBalance aB
                   JOIN AccountPendingBalance aPB
                      ON aB.accountID = aPB.accountID
                   LEFT JOIN transaction t
                      ON aB.startTransactionID = t.transactionID;`);
}

function createStartTransaction(balance, accountID) {
  return transactionTable.createTransaction({
    transactionDate: DateTime.now().toISO(),
    transactionAmt: balance,
    transactionMemo: `Starting balance`,
    accountID,
    categoryID: 1, //Available to Budget
  });
}

async function createAccount(account) {
  //TODO surround with transaction
  const balance = account.startingBalance;
  delete account.startingBalance;
  let insertResult = await tableInsert(accountTableName, account);

  if (balance && balance !== 0) {
    const startTransactionResult = await createStartTransaction(
      balance,
      insertResult.insertId
    );

    await updateAccount({
      accountID: insertResult.insertId,
      startingBalance: balance,
      startTransactionID: startTransactionResult.insertId,
    });
  }

  return insertResult;
}

async function updateAccount(account) {
  const balance = account.startingBalance;
  delete account.startingBalance;

  if (balance && balance !== 0) {
    if (account.startTransactionID) {
      transactionTable.updateTransaction({
        transactionID: account.startTransactionID,
        transactionAmt: balance,
      });
    } else {
      const startTransaction = await createStartTransaction(
        balance,
        account.accountID
      );
      account.startTransactionID = startTransaction.insertId;
    }
  }

  return tableUpdate(accountTableName, account, "accountID");
}

async function deleteAccount(id) {
  let result;
  try {
    result = await tableDelete(accountTableName, "accountID", id);
  } catch (error) {
    // if the account is referenced by a transaction other then the start transaction, set the account end transaction to remove the balance from the budget
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      //TODO replace with get account by id
      const accounts = await getSettings();
      const account = accounts.find((account) => account.accountID === id);

      const accountTransactions = await querySql(
        `SELECT * FROM transaction 
         WHERE accountID = ?
         LIMIT 2;`,
        [id]
      );

      //if there are more then 1 transactions, create an end transaction and update the account
      if (accountTransactions.length > 1) {
        const endTransaction = await transactionTable.createTransaction({
          transactionDate: DateTime.now().toISO(),
          transactionAmt: -1 * account.pendingBalance,
          transactionMemo: `Account deleted`,
          accountID: id,
          categoryID: 1, //Available to Budget
        });

        result = await updateAccount({
          accountID: id,
          endTransactionID: endTransaction.insertId,
        });
        //if the only transaction is the start transaction delete it and try deleting the account again
      } else if (
        accountTransactions[0].transactionID === account.startTransactionID
      ) {
        await updateAccount({
          accountID: id,
          startTransactionID: null,
        });

        await transactionTable.deleteTransaction(
          accountTransactions[0].transactionID
        );

        result = await deleteAccount(id);
      }
    } else throw error;
  }
  return result;
}

module.exports = {
  getAccounts,
  getAccountBalance,
  getSettings,
  createAccount,
  updateAccount,
  deleteAccount,
};
