// When a new transaction is a paycheque to fill the envelopes from, and what
// the question about it shows. Pure.
import { DateTime } from "luxon";

const AVAILABLE_TO_BUDGET = 1;

// How far back pay is looked for, this month included
const PAY_MONTHS = 6;

const isMoneyIn = (transaction) =>
  transaction.categoryID === AVAILABLE_TO_BUDGET &&
  transaction.transactionAmt > 0;

/** "2022-12" of a date, which is text or a Luxon DateTime */
const monthOf = (date) =>
  (DateTime.isDateTime(date) ? date.toISODate() : date).slice(0, 7);

/**
 * The new transactions that may be a paycheque. Only this month's count: the
 * envelopes are filled for the current month.
 */
export const moneyInNow = (transactions) =>
  transactions.filter(
    (one) =>
      isMoneyIn(one) &&
      monthOf(one.transactionDate) === monthOf(DateTime.now()),
  );

/**
 * The household's usual paycheque: each recent month's largest amount into
 * Available to Budget, and the middle one of those. So gifts next to the pay
 * don't lower it, and one big month doesn't raise it. Balances that accounts
 * started or ended with aren't pay. Null without any money in.
 *
 * @param {object[]} transactions - every transaction, the new ones too: with
 *   no history they are their own measure, so a new user is always asked
 * @param {object[]} accounts - every account, the deleted ones too
 */
export function usualPay(transactions, accounts) {
  const balances = new Set(
    accounts.flatMap((one) => [one.startTransactionID, one.endTransactionID]),
  );
  const now = DateTime.now();
  const first = monthOf(now.minus({ months: PAY_MONTHS - 1 }));
  const largest = new Map();
  for (const one of transactions.filter(isMoneyIn)) {
    const month = monthOf(one.transactionDate);
    if (month < first || month > monthOf(now)) continue;
    if (balances.has(one.transactionID)) continue;
    largest.set(month, Math.max(largest.get(month) ?? 0, one.transactionAmt));
  }
  const sorted = [...largest.values()].sort((a, b) => a - b);
  // Of two middle ones the larger: the smaller may be a month without pay
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

/** Whether an amount is in the rough range of the usual pay: half to double */
export const isLikePay = (amount, usual) =>
  usual === null || (amount >= usual / 2 && amount <= usual * 2);

const toCents = (amount) => Math.round(amount * 100) / 100;

/**
 * @param {object[]} transfers - what Got Paid would make
 * @param {object[]} balances - every envelope's name and balance
 */
export function fillPlan(transfers, balances) {
  const byID = new Map(balances.map((one) => [one.categoryID, one]));
  const total = toCents(
    transfers.reduce((sum, transfer) => sum + transfer.catTranAmt, 0),
  );
  return {
    envelopes: transfers.map((transfer) => ({
      categoryID: transfer.toCategoryID,
      name: byID.get(transfer.toCategoryID)?.categoryName,
      amount: transfer.catTranAmt,
    })),
    total,
    after: toCents((byID.get(AVAILABLE_TO_BUDGET)?.Balance ?? 0) - total),
  };
}
