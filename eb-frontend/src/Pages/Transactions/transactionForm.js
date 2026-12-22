// What the transaction dialog fills in by itself, and what it saves. Pure.
import { DateTime } from "luxon";
import { formatMoney } from "../../utils/common";

export const AVAILABLE_TO_BUDGET = 1;
export const ACCOUNT_TRANSFER = 2;

/** What happened, instead of a sign on the amount */
export const SPENT = "spent";
export const RECEIVED = "received";
export const BETWEEN = "between";

export const kindOf = (row) => (row?.transactionAmt > 0 ? RECEIVED : SPENT);

/** The amount to save: the kind says the sign, however it was typed */
export const signedAmount = (kind, amount) =>
  kind === RECEIVED ? Math.abs(amount) : -Math.abs(amount);

const toISODate = (date) =>
  DateTime.isDateTime(date) ? date.toISODate() : date;

const newestFirst = (a, b) =>
  toISODate(b.transactionDate).localeCompare(toISODate(a.transactionDate)) ||
  b.transactionID - a.transactionID;

/** The envelope the vendor's newest purchase came out of, if any */
export const usualEnvelope = (transactions, vendorID) =>
  transactions
    .filter(
      (row) =>
        vendorID &&
        row.vendorID === vendorID &&
        row.transactionAmt < 0 &&
        row.categoryID !== ACCOUNT_TRANSFER,
    )
    .sort(newestFirst)[0]?.categoryID ?? null;

/** The account of the newest transaction, or the only one there is */
export function lastAccount(transactions, accounts) {
  const isOpen = new Set(accounts.map((account) => account.accountID));
  const last = transactions
    .filter(
      (row) => isOpen.has(row.accountID) && row.categoryID !== ACCOUNT_TRANSFER,
    )
    .sort(newestFirst)[0];
  if (last) return last.accountID;
  return accounts.length === 1 ? accounts[0].accountID : null;
}

/** "$934.40 left", or "$6.88 over" for an overspent envelope */
export const leftText = (balance) =>
  balance < 0
    ? `${formatMoney(-balance)} over`
    : `${formatMoney(balance)} left`;

/** What the message says once a transaction is saved */
export function savedText({ envelope, balance, amount }) {
  if (balance === undefined) return "Saved.";
  // Rounded to cents: a floating point sum could say "-$0.00"
  const after = Math.round((balance + amount) * 100) / 100;
  return `Saved. ${envelope} ${after < 0 ? "is" : "has"} ${leftText(after)}.`;
}

/**
 * The two transactions that move money between the user's own accounts. They
 * are in the Account Transfer envelope, so no envelope changes.
 */
export const accountMove = ({ from, to, amount, date, memo }) =>
  [
    { accountID: from, transactionAmt: -Math.abs(amount) },
    { accountID: to, transactionAmt: Math.abs(amount) },
  ].map((half) => ({
    ...half,
    transactionDate: date,
    categoryID: ACCOUNT_TRANSFER,
    vendorID: null,
    transactionMemo: memo,
    transactionPending: 0,
    newRow: true,
  }));
