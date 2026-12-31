// Finds the file's transactions that the account may have already. Pure.
import { DateTime } from "luxon";
import { placeKey } from "./placeName";

// A purchase typed on Friday often posts on Monday
const NEARBY_DAYS = 5;

const daysApart = (a, b) =>
  Math.abs(DateTime.fromISO(a).diff(DateTime.fromISO(b), "days").days);

// A bill entered ahead, with last time's amount, is still that bill
const isLikeAmount = (a, b) => a > 0 === b > 0 && Math.max(a / b, b / a) <= 2;

/**
 * Compares each row with the account's transactions of the same amount, and
 * with its pending ones at the same place, whose amount may have changed. One
 * transaction matches only one row, and rows are never compared with each
 * other: two equal coffees in a day are two coffees.
 *
 * @param {object[]} rows - From toRows
 * @param {object[]} transactions - The account's, without its starting balance
 * @param {object[]} vendors
 * @returns {(null | { sure: boolean, transaction: object })[]} per row: null,
 *   or the transaction it matches: `sure` with the same amount on the same day,
 *   else within NEARBY_DAYS
 */
export function findDuplicates(rows, transactions, vendors) {
  const vendorKeys = new Map(
    vendors.map((one) => [one.vendorID, placeKey(one.vendorName)]),
  );
  const matches = rows.map(() => null);
  const free = new Set(transactions);
  const match = (index, sure, fits) => {
    if (matches[index]) return;
    for (const transaction of free) {
      if (!fits(transaction, rows[index])) continue;
      matches[index] = { sure, transaction };
      free.delete(transaction);
      return;
    }
  };
  const sameAmount = (t, row) => t.transactionAmt === row.amount;
  const sameDay = (t, row) =>
    sameAmount(t, row) && t.transactionDate === row.date;
  const isNear = (t, row) =>
    daysApart(t.transactionDate, row.date) <= NEARBY_DAYS;
  const samePlace = (t, row) =>
    placeKey(t.transactionMemo) === placeKey(row.memo);

  // "Hydro One" in "HYDRO ONE PAYMENT 1234"
  const sameVendor = (t, row) => {
    const name = vendorKeys.get(t.vendorID);
    const place = placeKey(row.vendorName || row.memo);
    return Boolean(name) && ` ${place} `.includes(` ${name} `);
  };

  // The surest matches first, so they aren't taken by a looser one
  rows.forEach((_, i) =>
    match(i, true, (t, row) => sameDay(t, row) && samePlace(t, row)),
  );
  rows.forEach((_, i) => match(i, true, sameDay));
  // The same place on another day came from an earlier import: another visit,
  // unless it is still pending
  rows.forEach((_, i) =>
    match(
      i,
      false,
      (t, row) =>
        sameAmount(t, row) &&
        isNear(t, row) &&
        (Boolean(t.transactionPending) || !samePlace(t, row)),
    ),
  );
  rows.forEach((_, i) =>
    match(
      i,
      false,
      (t, row) =>
        Boolean(t.transactionPending) &&
        isLikeAmount(t.transactionAmt, row.amount) &&
        isNear(t, row) &&
        (sameVendor(t, row) ||
          (Boolean(placeKey(row.memo)) && samePlace(t, row))),
    ),
  );
  return matches;
}
