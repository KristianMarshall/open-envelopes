// When an account was last compared with the bank, in words, and what may
// explain a difference (docs/code/account-check.md). Pure: AccountBalance and
// AccountCheckDialog show it.
import { DateTime } from "luxon";

// After this many days the Accounts panel shows the date in orange
const OLD_AFTER_DAYS = 30;

const daysSince = (date, today) =>
  Math.round(today.startOf("day").diff(DateTime.fromISO(date), "days").days);

/** @param {string|null} date - `accountCheckedDate`, yyyy-MM-dd */
export function checkedText(date, today = DateTime.now()) {
  if (!date) return "Not checked yet";
  const days = daysSince(date, today);
  if (days <= 0) return "Checked today";
  if (days === 1) return "Checked yesterday";
  if (days < 14) return `Checked ${days} days ago`;
  if (days < 61) return `Checked ${Math.floor(days / 7)} weeks ago`;
  if (days < 365) return `Checked ${Math.floor(days / 30.4)} months ago`;
  return "Checked over a year ago";
}

export const isCheckOld = (date, today = DateTime.now()) =>
  Boolean(date) && daysSince(date, today) > OLD_AFTER_DAYS;

const toCents = (amount) => Math.round(amount * 100);

/** How much more the bank has than the app (dollars) */
export const differenceOf = (bankBalance, balance) =>
  (toCents(bankBalance) - toCents(balance)) / 100;

/**
 * The pending transactions that would explain a difference if they have gone
 * through: the one for exactly that amount (the oldest of several), else all
 * of them when they add up to it, else none.
 *
 * @param {object[]} pending - the account's, newest first
 * @param {number} difference - from `differenceOf`
 */
export function findCleared(pending, difference) {
  const cents = toCents(difference);
  if (cents === 0) return [];
  const exact = pending.findLast(
    (row) => toCents(row.transactionAmt) === cents,
  );
  if (exact) return [exact];
  const total = pending.reduce(
    (sum, row) => sum + toCents(row.transactionAmt),
    0,
  );
  return total === cents ? pending : [];
}
