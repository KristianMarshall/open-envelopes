const { DateTime } = require("luxon");
const { querySql } = require("../db");

function getAccountActivityReport(endDate = DateTime.now()) {
  return querySql(
    `SELECT SUM(income) as income,SUM(expenses) as expenses, transactionMonth as "date" 
     FROM AccountActivityReport
     GROUP BY transactionMonth
     HAVING date <= ?`,
    [endDate.toISO()]
  );
}

function getAccountActivityReportByAccount(endDate = DateTime.now()) {
  return querySql(
    `SELECT accountID, income, expenses, transactionMonth as "date" 
     FROM AccountActivityReport
     WHERE transactionMonth <= ?`,
    [endDate.toISO()]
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

module.exports = {
  getAccountActivityReport,
  getAccountBalanceReport,
  getAccountBalanceReportByAccount,
  getAccountActivityReportByAccount,
};
