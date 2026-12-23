// Finds the file's transactions that the account may have already. Pure.
import { DateTime } from "luxon";
import { placeKey } from "./placeName";

// A purchase typed on Friday often posts on Monday
const NEARBY_DAYS = 5;

const daysApart = (a, b) =>
  Math.abs(DateTime.fromISO(a).diff(DateTime.fromISO(b), "days").days);

/**
 * Compares each row with the account's transactions of the same amount. One
 * transaction matches only one row, and rows are never compared with each
 * other: two equal coffees in a day are two coffees.
 *
 * @param {object[]} rows - From toRows
 * @param {object[]} transactions - The account's, without its starting balance
 * @returns {(null | { sure: boolean, transaction: object })[]} per row: null,
 *   or the transaction it matches: `sure` on the same day, else within
 *   NEARBY_DAYS
 */
export function findDuplicates(rows, transactions) {
  const matches = rows.map(() => null);
  const free = new Set(transactions);
  const match = (index, sure, fits) => {
    if (matches[index]) return;
    for (const transaction of free) {
      if (transaction.transactionAmt !== rows[index].amount) continue;
      if (!fits(transaction, rows[index])) continue;
      matches[index] = { sure, transaction };
      free.delete(transaction);
      return;
    }
  };
  const sameDay = (t, row) => t.transactionDate === row.date;
  const samePlace = (t, row) =>
    placeKey(t.transactionMemo) === placeKey(row.memo);

  // The surest matches first, so they aren't taken by a looser one
  rows.forEach((_, i) =>
    match(i, true, (t, row) => sameDay(t, row) && samePlace(t, row)),
  );
  rows.forEach((_, i) => match(i, true, sameDay));
  // The same place on another day came from an earlier import: another visit
  rows.forEach((_, i) =>
    match(
      i,
      false,
      (t, row) =>
        !samePlace(t, row) &&
        daysApart(t.transactionDate, row.date) <= NEARBY_DAYS,
    ),
  );
  return matches;
}
