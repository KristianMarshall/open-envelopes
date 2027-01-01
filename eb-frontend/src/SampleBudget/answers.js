// The sample budget's worked-out answers (docs/code/sample-budget.md): what
// the server's views, procedures and report queries answer, computed from the
// raw rows instead. Each function takes `db`, the sample's tables as GET
// returns them ({ transaction, categoryTransfer, category, catGroup, account,
// vendor, netWorth, netWorthCategory, loan, timeOptions }), and returns what the
// matching route sends. engine.js calls them for every read, so a write shows
// everywhere.
//
// They copy backend SQL: after changing one of those queries, change its
// function here too. The contract test "the sample budget's answers match the
// server's" (tests/specs/api.spec.js) feeds the e2e seed's rows through them
// and fails until they agree again.
//
// Money is added up in whole cents, as the database adds up DECIMALs. A SQL
// SUM over no rows is null, and the answers keep those nulls.

import { DateTime } from "luxon";
import { loanStatus } from "../utils/loan";
import { paydaysBefore } from "../utils/paydays";

const AVAILABLE = 1; // Available to Budget
const ACCOUNT_TRANSFER = 2;

const toCents = (amount) => Math.round(amount * 100);
const fromCents = (cents) => (cents === null ? null : cents / 100);
/** Adds a row's amount to `cents` (null until the first one, like SUM) */
const add = (cents, amount) => (cents ?? 0) + toCents(amount);
/** MySQL's ROUND of a DECIMAL: halves away from zero */
const roundCents = (cents) => Math.sign(cents) * Math.round(Math.abs(cents) - 1e-9);
const byID = (key) => (a, b) => a[key] - b[key];
const newestFirst = (dateKey, idKey) => (a, b) =>
  b[dateKey].localeCompare(a[dateKey]) || b[idKey] - a[idKey];
const month = (isoDate) => isoDate.slice(0, 7);
// The database's text order (case-insensitive)
const byText = (key) => (a, b) =>
  a[key].localeCompare(b[key], "en", { sensitivity: "base" });

// --- The raw lists, in the order their routes give them ---------------------

export const transactionList = (db) =>
  [...db.transaction].sort(newestFirst("transactionDate", "transactionID"));

export const categoryTransferList = (db) =>
  [...db.categoryTransfer].sort(newestFirst("catTranDate", "catTranID"));

export const categoryList = (db) =>
  [...db.category].sort((a, b) => a.catGroupID - b.catGroupID || a.categoryID - b.categoryID);

export const accountList = (db, filterDeleted) =>
  db.account.filter((account) => !filterDeleted || account.endTransactionID === null);

export const vendorList = (db) => [...db.vendor].sort(byText("vendorName"));

export const netWorthCategoryList = (db) =>
  [...db.netWorthCategory].sort(
    (a, b) => byText("netWorthCatName")(a, b) || a.netWorthCatID - b.netWorthCatID,
  );

export const timeOptionList = (db) =>
  [...db.timeOptions].sort((a, b) => a.timeOpLength - b.timeOpLength);

// --- Balances (views AccountBalance, AccountPendingBalance, CategoryBalance) --

/** Each open account's balance (no pending) and pending balance, in cents */
function accountSums(db) {
  return db.account
    .filter((account) => account.endTransactionID === null)
    .sort(byID("accountID"))
    .map((account) => {
      let balance = 0;
      let pending = 0;
      for (const row of db.transaction) {
        if (row.accountID !== account.accountID) continue;
        pending += toCents(row.transactionAmt);
        if (!row.transactionPending) balance += toCents(row.transactionAmt);
      }
      return { account, balance, pending };
    });
}

/** GET account/balance */
export const accountBalances = (db, filterHidden) =>
  accountSums(db)
    .filter(({ account }) => !filterHidden || !account.accountHidden)
    .map(({ account, balance, pending }) => ({
      accountID: account.accountID,
      accountName: account.accountName,
      accountHidden: account.accountHidden,
      balance: balance / 100,
      pendingBalance: pending / 100,
    }));

/** GET account/settings */
export const accountSettings = (db) =>
  accountSums(db).map(({ account, balance, pending }) => {
    const start = db.transaction.find(
      (row) => row.transactionID === account.startTransactionID,
    );
    return {
      accountID: account.accountID,
      accountName: account.accountName,
      accountHidden: account.accountHidden,
      accountInNetWorth: account.accountInNetWorth,
      startTransactionID: account.startTransactionID,
      startingBalance: start?.transactionAmt ?? null,
      startingDate: start?.transactionDate ?? null,
      balance: balance / 100,
      pendingBalance: pending / 100,
    };
  });

/**
 * Each envelope's balance on `toDate` (all dates when null), in cents: its
 * transactions plus transfers in less transfers out. Null for an envelope
 * with neither (SUM over no rows). Account Transfer has none.
 */
function envelopeBalances(db, toDate = null) {
  const balances = new Map();
  const addTo = (categoryID, amount) =>
    balances.set(categoryID, add(balances.get(categoryID), amount));
  for (const row of db.transaction)
    if (row.categoryID !== ACCOUNT_TRANSFER && (!toDate || row.transactionDate <= toDate))
      addTo(row.categoryID, row.transactionAmt);
  for (const row of db.categoryTransfer) {
    if (toDate && row.catTranDate > toDate) continue;
    addTo(row.toCategoryID, row.catTranAmt);
    addTo(row.fromCategoryID, -row.catTranAmt);
  }
  return balances;
}

/** GET category/balance */
export function categoryBalances(db, filterHidden) {
  const balances = envelopeBalances(db);
  return categoryList(db)
    .filter(
      (category) =>
        category.categoryID !== ACCOUNT_TRANSFER &&
        !category.categoryDeleted &&
        (!filterHidden || !category.categoryHidden),
    )
    .map((category) => ({
      categoryID: category.categoryID,
      categoryName: category.categoryName,
      Balance: fromCents(balances.get(category.categoryID) ?? null),
    }));
}

// --- The Dashboard (procedure getDashboardTable) ----------------------------

/** GET dashboard: [[dates], envelopes, groups] for the month of `endDate` */
export function dashboard(db, endDate) {
  const end = DateTime.fromISO(endDate).endOf("month");
  const toDate = end.toISODate();
  const fromDate = end.startOf("month").toISODate();
  const inMonth = (date) => date >= fromDate && date <= toDate;

  const balances = envelopeBalances(db, toDate);
  const activity = new Map();
  for (const row of db.transaction)
    if (row.categoryID !== ACCOUNT_TRANSFER && inMonth(row.transactionDate))
      activity.set(row.categoryID, add(activity.get(row.categoryID), row.transactionAmt));
  const budgeted = new Map();
  for (const row of db.categoryTransfer) {
    if (!inMonth(row.catTranDate)) continue;
    budgeted.set(row.toCategoryID, add(budgeted.get(row.toCategoryID), row.catTranAmt));
    budgeted.set(row.fromCategoryID, add(budgeted.get(row.fromCategoryID), -row.catTranAmt));
  }
  const frequencies = new Map(db.timeOptions.map((option) => [option.timeOpID, option]));

  const envelopes = categoryList(db)
    .filter(
      (category) =>
        category.categoryID !== ACCOUNT_TRANSFER &&
        !category.categoryDeleted &&
        !category.categoryHidden,
    )
    .map((category) => {
      const frequency = frequencies.get(category.timeOpID);
      return {
        categoryID: category.categoryID,
        catGroupID: category.catGroupID,
        categoryHidden: category.categoryHidden,
        categoryDeleted: category.categoryDeleted,
        Envelope: category.categoryName,
        Balance: fromCents(balances.get(category.categoryID) ?? null),
        Activity: fromCents(activity.get(category.categoryID) ?? null),
        "Total Budgeted": fromCents(budgeted.get(category.categoryID) ?? null),
        categoryBudget: category.categoryBudget,
        timeOpLength: frequency?.timeOpLength ?? null,
        timeOpName: frequency?.timeOpName ?? null,
      };
    });
  return [
    [{ Date: toDate, "Start Date": fromDate, "End Date": toDate }],
    envelopes,
    [...db.catGroup].sort(byID("catGroupID")),
  ];
}

// --- Got Paid (AutoCatTrans.sql) ---------------------------------------------

/**
 * GET envelope-transfer/autoTransfer: the transfers Got Paid makes on `date`.
 * Each envelope gets its monthly budget less what was moved in this month
 * (Extra transfers excluded), divided by the paycheques left this month.
 */
export function autoTransfers(db, date) {
  const monthOf = month(date);
  const thisMonth = db.categoryTransfer.filter((row) => month(row.catTranDate) === monthOf);
  const lastPaycheque = thisMonth
    .filter((row) => row.catTranAutoTran !== null)
    .sort(newestFirst("catTranDate", "catTranID"))[0];
  const paycheques = lastPaycheque?.catTranAutoTran ?? 0;

  const lengths = new Map(db.timeOptions.map((option) => [option.timeOpID, option.timeOpLength]));
  const pay = db.category.find((category) => category.categoryID === AVAILABLE);
  const perYear = lengths.get(pay?.timeOpID);
  // A payday that passed without Got Paid isn't still to come
  const gone = Math.max(paycheques, paydaysBefore({ payDate: pay?.payDate, timeOpLength: perYear }, date));
  const left = Math.max(perYear === undefined ? 1 : Math.floor(perYear / 12) - gone, 1);

  const moved = new Map();
  for (const row of thisMonth) {
    if (row.catTranExtra) continue;
    moved.set(row.toCategoryID, add(moved.get(row.toCategoryID), row.catTranAmt));
    moved.set(row.fromCategoryID, add(moved.get(row.fromCategoryID), -row.catTranAmt));
  }

  return [...db.category]
    .sort(byID("categoryID"))
    .filter(
      (category) =>
        category.categoryID !== AVAILABLE && !category.categoryHidden && !category.categoryDeleted,
    )
    .map((category) => {
      const monthly = roundCents(
        (toCents(category.categoryBudget ?? 0) * (lengths.get(category.timeOpID) ?? 12)) / 12,
      );
      const cents = roundCents((monthly - (moved.get(category.categoryID) ?? 0)) / left);
      return {
        catTranDate: date,
        catTranAmt: cents / 100,
        fromCategoryID: AVAILABLE,
        toCategoryID: category.categoryID,
        catTranMemo: `Auto Transfer ${paycheques + 1}`,
        catTranAutoTran: paycheques + 1,
        catTranExtra: 0,
      };
    })
    .filter((transfer) => transfer.catTranAmt > 0);
}

// --- Account Reports (Reports.queries.js, view AccountBalanceReport) --------

/** GET reports/account/activity: income and expenses per account and month */
export function accountActivity(db, endDate, filterCategories = []) {
  const skipped = new Set([ACCOUNT_TRANSFER, ...filterCategories]);
  const accounts = new Map(db.account.map((account) => [account.accountID, account]));
  const sums = new Map();
  for (const row of db.transaction) {
    const account = accounts.get(row.accountID);
    if (!account || skipped.has(row.categoryID)) continue;
    if (row.transactionID === account.startTransactionID) continue;
    if (row.transactionID === account.endTransactionID) continue;
    const date = month(row.transactionDate);
    if (date > month(endDate)) continue;
    const key = `${row.accountID} ${date}`;
    const sum = sums.get(key) ?? { accountID: row.accountID, date, income: 0, expenses: 0 };
    if (row.transactionAmt > 0) sum.income += toCents(row.transactionAmt);
    else sum.expenses += toCents(row.transactionAmt);
    sums.set(key, sum);
  }
  return [...sums.values()]
    .map((sum) => ({ ...sum, income: sum.income / 100, expenses: sum.expenses / 100 }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.accountID - b.accountID);
}

/** GET reports/spending: each envelope's total by vendor for each of 12 months */
export function spending(db, endDate) {
  const last = DateTime.fromISO(endDate).startOf("month");
  const firstMonth = last.minus({ months: 11 }).toFormat("yyyy-MM");
  const openedOrClosed = new Set(
    db.account.flatMap((account) => [account.startTransactionID, account.endTransactionID]),
  );
  const sums = new Map();
  for (const row of db.transaction) {
    const date = month(row.transactionDate);
    if (row.categoryID === ACCOUNT_TRANSFER || openedOrClosed.has(row.transactionID)) continue;
    if (date < firstMonth || date > last.toFormat("yyyy-MM")) continue;
    const { categoryID, vendorID } = row;
    const key = `${categoryID} ${vendorID} ${date}`;
    const sum = sums.get(key) ?? { categoryID, vendorID, date, amount: 0 };
    sum.amount += toCents(row.transactionAmt);
    sums.set(key, sum);
  }
  return [...sums.values()]
    .map((sum) => ({ ...sum, amount: sum.amount / 100 }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.categoryID - b.categoryID || a.vendorID - b.vendorID,
    );
}

/**
 * GET reports/account/balance: each account's balance at the end of every
 * month that has a transaction (any account's), up to `endDate`'s month.
 * Ended accounts are 0 throughout.
 */
export function accountBalanceHistory(db, endDate) {
  const months = [...new Set(db.transaction.map((row) => month(row.transactionDate)))].sort();
  const rows = [];
  for (const account of [...db.account].sort(byID("accountID"))) {
    const monthly = new Map();
    if (account.endTransactionID === null)
      for (const row of db.transaction)
        if (row.accountID === account.accountID)
          monthly.set(month(row.transactionDate), add(monthly.get(month(row.transactionDate)), row.transactionAmt));
    let balance = 0;
    for (const date of months) {
      balance += monthly.get(date) ?? 0;
      if (date <= month(endDate))
        rows.push({ accountID: account.accountID, accountBalance: balance / 100, date });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.accountID - b.accountID);
}

// --- Net Worth (getNetWorthReport in Reports.queries.js) --------------------

const NET_WORTH_MONTHS = 12;

/** GET networth/loan (getLoans in Loan.queries.js) */
export const loanList = (db) =>
  netWorthCategoryList(db).flatMap(({ netWorthCatID, netWorthCatName, netWorthCatDeleted }) =>
    netWorthCatDeleted
      ? []
      : db.loan
          .filter((loan) => loan.netWorthCatID === netWorthCatID)
          .map((loan) => ({ ...loan, netWorthCatName })),
  );

/**
 * GET reports/networthReport: a series per budget account in net worth and
 * per item, and every series' value in each of the 12 months to `endDate`.
 */
export function netWorthReport(db, endDate, today) {
  const now = DateTime.fromISO(today);
  const lastMonth = DateTime.fromISO(endDate).startOf("month");
  const months = Array.from({ length: NET_WORTH_MONTHS }, (_, index) => {
    const start = lastMonth.minus({ months: NET_WORTH_MONTHS - 1 - index });
    return {
      date: start.toFormat("yyyy-MM"),
      cutoff: start.hasSame(now, "month") ? today : start.endOf("month").toISODate(),
    };
  });
  const rangeEnd = lastMonth.endOf("month").toISODate();

  const accounts = db.account
    .filter((account) => account.accountInNetWorth)
    .sort(byID("accountID"));
  const items = netWorthCategoryList(db).filter((item) => !item.netWorthCatDeleted);

  const allSeries = [
    ...accounts.map((account) => ({
      series: {
        key: `account-${account.accountID}`,
        source: "account",
        id: account.accountID,
        name: account.accountName,
      },
      values: months.map(({ date }) => {
        let cents = 0;
        for (const row of db.transaction)
          if (
            row.accountID === account.accountID &&
            !row.transactionPending &&
            row.transactionDate <= rangeEnd &&
            month(row.transactionDate) <= date
          )
            cents += toCents(row.transactionAmt);
        return cents;
      }),
    })),
    ...items.map((item) => {
      const loan = db.loan.find((row) => row.netWorthCatID === item.netWorthCatID);
      const entries = db.netWorth
        .filter((entry) => entry.netWorthCatID === item.netWorthCatID && entry.netWorthDate <= rangeEnd)
        .sort((a, b) => a.netWorthDate.localeCompare(b.netWorthDate) || a.netWorthID - b.netWorthID);
      return {
        series: {
          key: `item-${item.netWorthCatID}`,
          source: "item",
          id: item.netWorthCatID,
          name: item.netWorthCatName,
          type: item.netWorthCatType,
        },
        values: months.map(({ cutoff }) => {
          if (loan) {
            const status = loanStatus(loan, entries, cutoff);
            return status && 0 - toCents(status.owed);
          }
          const latest = entries.filter((entry) => entry.netWorthDate <= cutoff).at(-1);
          return latest ? toCents(latest.netWorthAmt) : null;
        }),
      };
    }),
  ].filter(({ values }) => values.some((cents) => cents));

  return {
    series: allSeries.map(({ series }) => series),
    months: months.map(({ date }, index) => {
      let assets = 0;
      let liabilities = 0;
      const values = {};
      for (const { series, values: seriesValues } of allSeries) {
        const cents = seriesValues[index];
        values[series.key] = cents === null ? null : cents / 100;
        if (cents > 0) assets += cents;
        else if (cents < 0) liabilities += cents;
      }
      return {
        date,
        values,
        assets: assets / 100,
        liabilities: liabilities / 100,
        net: (assets + liabilities) / 100,
      };
    }),
  };
}
