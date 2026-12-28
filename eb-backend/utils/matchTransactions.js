// Finds which rows of a bank statement an account may have already, for the
// assistant's import. Pure. The CSV import on the Transactions page has its
// own check in the browser (findDuplicates.js there), which can also ask the
// user about each one.
const { DateTime } = require("luxon");

// A purchase typed on Friday often posts on Monday
const NEARBY_DAYS = 5;

const daysApart = (a, b) =>
  Math.abs(DateTime.fromISO(a).diff(DateTime.fromISO(b), "days").days);

const sameText = (a, b) =>
  Boolean(a) && a?.trim().toLowerCase() === b?.trim().toLowerCase();

/**
 * Compares each row with the account's transactions of the same amount. One
 * transaction matches only one row, and rows are never compared with each
 * other: two equal coffees in a day are two coffees.
 *
 * @param {{ date: string, amount: number, memo?: string, vendorName?: string }[]} rows
 * @param {object[]} transactions - With transactionDate, transactionAmt,
 *   transactionMemo and vendorName
 * @returns {(null | { sameDay: boolean, transaction: object })[]} per row:
 *   null, or the transaction it matches, on the same day or within
 *   NEARBY_DAYS
 */
function matchTransactions(rows, transactions) {
  const matches = rows.map(() => null);
  const free = new Set(transactions);
  const match = (sameDay, fits) =>
    rows.forEach((row, index) => {
      if (matches[index]) return;
      for (const transaction of free) {
        if (transaction.transactionAmt !== row.amount) continue;
        if (!fits(transaction, row)) continue;
        matches[index] = { sameDay, transaction };
        free.delete(transaction);
        return;
      }
    });
  const onDay = (t, row) => t.transactionDate === row.date;
  const samePlace = (t, row) =>
    sameText(t.vendorName, row.vendorName) || sameText(t.transactionMemo, row.memo);

  // The surest matches first, so they aren't taken by a looser one
  match(true, (t, row) => onDay(t, row) && samePlace(t, row));
  match(true, onDay);
  match(false, (t, row) => daysApart(t.transactionDate, row.date) <= NEARBY_DAYS);
  return matches;
}

module.exports = { matchTransactions, NEARBY_DAYS };
