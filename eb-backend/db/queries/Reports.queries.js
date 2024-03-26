const { DateTime } = require("luxon");
const { querySql } = require("../db");

function getAccountActivityReportByAccount(
  endDate = DateTime.now(),
  filterCategories
) {
  const filterCategoriesSql = filterCategories?.split(",")?.map(Number) || [];

  return querySql(
    `SELECT 
    a.accountID,
    DATE_FORMAT(t.transactionDate, '%Y-%m') AS "date",
    SUM(CASE
        WHEN t.transactionAmt > 0 THEN t.transactionAmt
        ELSE 0
        END) AS income,
    SUM(CASE
        WHEN t.transactionAmt < 0 THEN t.transactionAmt
        ELSE 0
        END) AS expenses
    FROM
      account a
        JOIN
      transaction t ON a.accountID = t.accountID
    WHERE NOT t.categoryID in (2${
      filterCategoriesSql.length > 0
        ? ", " + filterCategoriesSql?.map(() => "?").join(", ")
        : ""
    }) 
      AND (t.transactionID != a.startTransactionID OR a.startTransactionID IS NULL)
      AND (t.transactionID != a.endTransactionID OR a.endTransactionID IS NULL)
    GROUP BY a.accountID , date
    HAVING date <= ?
    ORDER BY date DESC, a.accountID;`,
    [...filterCategoriesSql, endDate.toISO()]
  );
}

function getAccountBalanceReport(endDate = DateTime.now()) {
  return querySql(
    `SELECT SUM(accountBalance) as accountBalance, transactionMonth as "date" 
     FROM AccountBalanceReport
     GROUP BY transactionMonth
     HAVING date <= ?`,
    [endDate.toISO()]
  );
}

function getAccountBalanceReportByAccount(endDate = DateTime.now()) {
  return querySql(
    `SELECT accountID, accountBalance, transactionMonth as "date" 
     FROM AccountBalanceReport
     WHERE transactionMonth <= ?`,
    [endDate.toISO()]
  );
}

function getNetWorthReport(endDate = DateTime.now()) {
  return querySql(
    `SELECT netWorthCatID, transactionMonth as "date", assets, debts, assets + debts as netWorth
     FROM NetWorthReport
     WHERE transactionMonth <= ?`,
    [endDate.toISO()]
  );
}

module.exports = {
  getAccountBalanceReport,
  getAccountBalanceReportByAccount,
  getAccountActivityReportByAccount,
  getNetWorthReport,
};
