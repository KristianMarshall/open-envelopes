import { expect, test } from "vitest";
import {
  accountActivity,
  accountBalanceHistory,
  accountBalances,
  autoTransfers,
  categoryBalances,
  dashboard,
  loanList,
  netWorthReport,
} from "./answers";

// A small budget: Available to Budget paid every two weeks, two envelopes
// (Food $100 a month, Fun untouched), Chequing opened with $500 on 1 Nov
const tables = () => ({
  timeOptions: [
    { timeOpID: 2, timeOpName: "Monthly", timeOpLength: 12 },
    { timeOpID: 3, timeOpName: "Bi-Weekly", timeOpLength: 26 },
  ],
  catGroup: [
    { catGroupID: 1, catGroupName: "Built-in" },
    { catGroupID: 3, catGroupName: "Everyday" },
  ],
  category: [
    { categoryID: 1, categoryName: "Available to Budget", categoryHidden: 0, categoryDeleted: 0, categoryBudget: 1000, timeOpID: 3, catGroupID: 1 },
    { categoryID: 2, categoryName: "Account Transfer", categoryHidden: 0, categoryDeleted: 0, categoryBudget: null, timeOpID: null, catGroupID: 1 },
    { categoryID: 3, categoryName: "Food", categoryHidden: 0, categoryDeleted: 0, categoryBudget: 100, timeOpID: 2, catGroupID: 3 },
    { categoryID: 4, categoryName: "Fun", categoryHidden: 0, categoryDeleted: 0, categoryBudget: 0, timeOpID: 2, catGroupID: 3 },
  ],
  account: [
    { accountID: 1, accountName: "Chequing", accountHidden: 0, accountInNetWorth: 1, startTransactionID: 1, endTransactionID: null },
  ],
  transaction: [
    { transactionID: 1, transactionDate: "2022-11-01", transactionAmt: 500, categoryID: 1, accountID: 1, transactionPending: 0 },
    { transactionID: 2, transactionDate: "2022-11-20", transactionAmt: -30.1, categoryID: 3, accountID: 1, transactionPending: 0 },
    { transactionID: 3, transactionDate: "2022-12-19", transactionAmt: -10.2, categoryID: 3, accountID: 1, transactionPending: 1 },
    { transactionID: 4, transactionDate: "2022-12-19", transactionAmt: -50, categoryID: 2, accountID: 1, transactionPending: 0 },
  ],
  categoryTransfer: [
    { catTranID: 1, catTranDate: "2022-12-02", catTranAmt: 50, fromCategoryID: 1, toCategoryID: 3, catTranAutoTran: 1, catTranExtra: 0 },
    { catTranID: 2, catTranDate: "2022-12-05", catTranAmt: 20, fromCategoryID: 1, toCategoryID: 3, catTranAutoTran: null, catTranExtra: 1 },
  ],
  netWorth: [
    { netWorthID: 1, netWorthDate: "2022-10-31", netWorthAmt: 900, netWorthCatID: 1 },
  ],
  loan: [],
  netWorthCategory: [
    { netWorthCatID: 1, netWorthCatName: "Car", netWorthCatType: "asset", netWorthCatHidden: 0, netWorthCatDeleted: 0 },
  ],
});

test("balances: an untouched envelope is null, a pending transaction counts for the envelope", () => {
  const balances = categoryBalances(tables(), false);
  expect(balances.map((row) => [row.categoryID, row.Balance])).toEqual([
    [1, 430],
    [3, 29.7],
    [4, null],
  ]);
});

test("account balances leave pending transactions out of the balance only", () => {
  expect(accountBalances(tables(), false)).toEqual([
    { accountID: 1, accountName: "Chequing", accountHidden: 0, balance: 419.9, pendingBalance: 409.7 },
  ]);
});

test("the Dashboard sums the month's activity and transfers, and the balance up to its end", () => {
  const [[dates], envelopes, groups] = dashboard(tables(), "2022-12-20");
  expect(dates).toEqual({ Date: "2022-12-31", "Start Date": "2022-12-01", "End Date": "2022-12-31" });
  const food = envelopes.find((row) => row.categoryID === 3);
  expect([food.Activity, food["Total Budgeted"], food.Balance]).toEqual([-10.2, 70, 29.7]);
  expect(envelopes.map((row) => row.categoryID)).toEqual([1, 3, 4]);
  expect(groups).toHaveLength(2);
});

test("Got Paid fills the month's budget less non-Extra transfers, over the paycheques left", () => {
  // Second paycheque of December: Food's $100 less the $50 already moved
  expect(autoTransfers(tables(), "2022-12-16")).toEqual([
    {
      catTranDate: "2022-12-16",
      catTranAmt: 50,
      fromCategoryID: 1,
      toCategoryID: 3,
      catTranMemo: "Auto Transfer 2",
      catTranAutoTran: 2,
      catTranExtra: 0,
    },
  ]);
  // First paycheque of January: half of $100
  expect(autoTransfers(tables(), "2023-01-06")[0].catTranAmt).toBe(50);
});

test("account activity leaves out the opening balance and account transfers", () => {
  expect(accountActivity(tables(), "2022-12-20")).toEqual([
    { accountID: 1, date: "2022-12", income: 0, expenses: -10.2 },
    { accountID: 1, date: "2022-11", income: 0, expenses: -30.1 },
  ]);
  expect(accountActivity(tables(), "2022-11-30", [3])).toEqual([]);
});

test("the account balance history runs through every month with a transaction", () => {
  expect(accountBalanceHistory(tables(), "2022-12-20")).toEqual([
    { accountID: 1, accountBalance: 409.7, date: "2022-12" },
    { accountID: 1, accountBalance: 469.9, date: "2022-11" },
  ]);
});

test("net worth carries an item's entry forward and counts settled transactions", () => {
  const report = netWorthReport(tables(), "2022-12-20", "2022-12-20");
  expect(report.series.map((series) => series.key)).toEqual(["account-1", "item-1"]);
  expect(report.months.at(-1)).toEqual({
    date: "2022-12",
    values: { "account-1": 419.9, "item-1": 900 },
    assets: 1319.9,
    liabilities: 0,
    net: 1319.9,
  });
  expect(report.months[0].values["item-1"]).toBeNull();
});

test("a loan's balance goes down by its payments since the last entry", () => {
  const db = tables();
  db.netWorthCategory.push({ netWorthCatID: 2, netWorthCatName: "Loan", netWorthCatType: "liability", netWorthCatDeleted: 0 });
  db.netWorth.push({ netWorthID: 2, netWorthDate: "2022-10-31", netWorthAmt: -1000, netWorthCatID: 2 });
  db.loan.push({ netWorthCatID: 2, loanKind: "other", loanRate: 12, loanPayment: 100, loanFrequency: 12, loanPayday: "2022-01-15" });
  const { months } = netWorthReport(db, "2022-12-20", "2022-12-20");
  expect(months.slice(-3).map((month) => month.values["item-2"])).toEqual([-1000, -910, -819.1]);
  expect(loanList(db)).toMatchObject([{ netWorthCatID: 2, netWorthCatName: "Loan" }]);
});
