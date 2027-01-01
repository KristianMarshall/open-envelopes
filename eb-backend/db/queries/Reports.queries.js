const { DateTime } = require("luxon");
const { querySql } = require("../db");
const { loanOwed } = require("../../utils/loan");
const { getLoans } = require("./Loan.queries");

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

// The spending report covers this many months, ending with the requested one
const SPENDING_MONTHS = 12;

/**
 * What went in and out of each envelope in each month by vendor, for the
 * Spending page: negative is money spent, a refund makes it less, and
 * Available to Budget's is the income. Whole months, as on the Dashboard: a transaction entered
 * ahead counts in its month. Account transfers and accounts' opening and
 * closing balances are left out.
 *
 * @param {DateTime} endDate - Any day in the last month to report on.
 * @returns {Promise<{categoryID: number, vendorID: number|null, date: string, amount: number}[]>}
 *   `date` is the month ("2022-12"); a month without transactions has no row.
 */
function getSpendingReport(endDate = DateTime.now()) {
  const lastMonth = endDate.startOf("month");
  return querySql(
    `SELECT
      t.categoryID,
      t.vendorID,
      DATE_FORMAT(t.transactionDate, '%Y-%m') AS "date",
      SUM(t.transactionAmt) AS amount
    FROM
      transaction t
        JOIN
      account a ON a.accountID = t.accountID
    WHERE t.categoryID != 2
      AND (t.transactionID != a.startTransactionID OR a.startTransactionID IS NULL)
      AND (t.transactionID != a.endTransactionID OR a.endTransactionID IS NULL)
      AND t.transactionDate BETWEEN ? AND ?
    GROUP BY t.categoryID, t.vendorID, date
    ORDER BY date, t.categoryID, t.vendorID;`,
    [
      lastMonth.minus({ months: SPENDING_MONTHS - 1 }).toISODate(),
      lastMonth.endOf("month").toISODate(),
    ]
  );
}

// The net worth chart shows this many months, ending with the requested one
const NET_WORTH_MONTHS = 12;

const toCents = (amount) => Math.round(amount * 100);

/**
 * Builds the net worth report: a series for each budget account and for each
 * asset or liability item, and every series' signed contribution to net worth
 * in each month of the window.
 *
 * - A budget account's value is its balance at the end of the month: the sum
 *   of its non-pending transactions dated on or before the month's last day.
 *   Closed accounts count until they close.
 * - An item's value is its latest entry dated on or before the month's last
 *   day (or today, in the current month). Entries are snapshots, so a month
 *   without one carries the previous entry forward, and an item with no entry
 *   yet is null. Entries are signed (a liability's are negative), so they
 *   count as stored. A loan's payments since the entry are taken off
 *   (utils/loan.js).
 * - Series that are 0 or null in every month are left out.
 *
 * Amounts are added up in cents so that decimals don't drift.
 *
 * @param {DateTime} endDate - Any day in the last month to report on.
 * @returns {Promise<{series: Object[], months: Object[]}>}
 */
async function getNetWorthReport(endDate = DateTime.now()) {
  const now = DateTime.now();
  const lastMonth = endDate.startOf("month");
  const months = Array.from({ length: NET_WORTH_MONTHS }, (_, index) => {
    const start = lastMonth.minus({ months: NET_WORTH_MONTHS - 1 - index });
    return {
      date: start.toFormat("yyyy-MM"),
      // Entries dated after today don't count yet
      cutoff: start.hasSame(now, "month")
        ? now.toISODate()
        : start.endOf("month").toISODate(),
    };
  });
  const rangeEnd = lastMonth.endOf("month").toISODate();

  const [accounts, accountMonthly, items, entries, loans] = await Promise.all([
    querySql(
      `SELECT accountID, accountName
       FROM account
       WHERE accountInNetWorth = 1
       ORDER BY accountID;`
    ),
    querySql(
      `SELECT accountID,
              DATE_FORMAT(transactionDate, '%Y-%m') AS month,
              SUM(transactionAmt) AS amount
       FROM transaction
       WHERE transactionPending = 0 AND transactionDate <= ?
       GROUP BY accountID, month
       ORDER BY accountID, month;`,
      [rangeEnd]
    ),
    querySql(
      `SELECT netWorthCatID, netWorthCatName, netWorthCatType
       FROM netWorthCategory
       WHERE netWorthCatDeleted = 0
       ORDER BY netWorthCatName, netWorthCatID;`
    ),
    querySql(
      `SELECT nw.netWorthCatID, nw.netWorthDate, nw.netWorthAmt
       FROM netWorth nw
         JOIN netWorthCategory nwC
         ON nwC.netWorthCatID = nw.netWorthCatID
       WHERE nwC.netWorthCatDeleted = 0 AND nw.netWorthDate <= ?
       ORDER BY nw.netWorthDate, nw.netWorthID;`,
      [rangeEnd]
    ),
    getLoans(),
  ]);

  // Every series with its value in cents for each month
  const allSeries = [
    ...accounts.map((account) => {
      const monthly = accountMonthly.filter(
        (row) => row.accountID === account.accountID
      );
      let next = 0;
      let balance = 0;
      return {
        series: {
          key: `account-${account.accountID}`,
          source: "account",
          id: account.accountID,
          name: account.accountName,
        },
        values: months.map(({ date }) => {
          while (next < monthly.length && monthly[next].month <= date)
            balance += toCents(monthly[next++].amount);
          return balance;
        }),
      };
    }),
    ...items.map((item) => {
      const itemEntries = entries.filter(
        (entry) => entry.netWorthCatID === item.netWorthCatID
      );
      const loan = loans.find((row) => row.netWorthCatID === item.netWorthCatID);
      let next = 0;
      let latest = null;
      return {
        series: {
          key: `item-${item.netWorthCatID}`,
          source: "item",
          id: item.netWorthCatID,
          name: item.netWorthCatName,
          type: item.netWorthCatType,
        },
        values: months.map(({ cutoff }) => {
          // A loan's balance is worked out from its latest entry
          if (loan) {
            const owed = loanOwed(loan, itemEntries, cutoff);
            return owed === null ? null : 0 - toCents(owed);
          }
          while (
            next < itemEntries.length &&
            itemEntries[next].netWorthDate <= cutoff
          )
            latest = toCents(itemEntries[next++].netWorthAmt);
          return latest;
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

module.exports = {
  getAccountBalanceReport,
  getAccountBalanceReportByAccount,
  getAccountActivityReportByAccount,
  getNetWorthReport,
  getSpendingReport,
};
