// When a new transaction is a paycheque to fill the envelopes from, and what
// the questions about it show. Pure.
import { DateTime } from "luxon";
import {
  extraPaydayOn,
  hasExtraPaydays,
  isBudgeted,
  keepFromExtra,
  monthlyNeeds,
} from "../../utils/paydays";

export const AVAILABLE_TO_BUDGET = 1;

// How far back pay is looked for, this month included
const PAY_MONTHS = 6;

const isMoneyIn = (transaction) =>
  transaction.categoryID === AVAILABLE_TO_BUDGET &&
  transaction.transactionAmt > 0;

/** The ISO date of a date, which is text or a Luxon DateTime */
const isoDate = (date) =>
  DateTime.isDateTime(date) ? date.toISODate() : date.slice(0, 10);
/** Its month: "2022-12" */
const monthOf = (date) => isoDate(date).slice(0, 7);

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

// Available to Budget as utils/paydays.js takes it, with its frequency's name
function payOf(categories, timeOptions) {
  const pay = categories.find((one) => one.categoryID === AVAILABLE_TO_BUDGET);
  const option = timeOptions.find((one) => one.timeOpID === pay.timeOpID);
  return {
    pay: { ...pay, timeOpLength: option?.timeOpLength },
    frequency: option?.timeOpName,
  };
}

const latestOf = (paycheques) =>
  paycheques.reduce((latest, one) =>
    isoDate(one.transactionDate) > isoDate(latest.transactionDate)
      ? one
      : latest,
  );

/**
 * "Is this your regular payday?", asked once for pay that some months bring a
 * third (or fifth) time: PaydayDialog's props, or null when there is nothing
 * to ask. The latest of the new paycheques is the payday.
 */
export function paydayQuestion(paycheques, categories, timeOptions) {
  const { pay, frequency } = payOf(categories, timeOptions);
  if (pay.payDate || pay.payDateAsked || !pay.categoryBudget) return null;
  if (!hasExtraPaydays(pay.timeOpLength)) return null;
  const latest = latestOf(paycheques);
  return {
    pay: { ...pay, payDate: isoDate(latest.transactionDate) },
    frequency,
    received: latest.transactionAmt,
  };
}

/**
 * What ExtraPaychequeDialog shows when the latest of the new paycheques is its
 * month's extra one, else null.
 */
export function extraPlan(paycheques, categories, timeOptions, balances) {
  const { pay } = payOf(categories, timeOptions);
  const payday = extraPaydayOn(
    pay,
    isoDate(latestOf(paycheques).transactionDate),
  );
  if (!payday) return null;
  const needs = monthlyNeeds(categories, timeOptions);
  const byID = new Map(balances.map((one) => [one.categoryID, one]));
  return {
    pay,
    payday,
    needs,
    keep: keepFromExtra(pay, payday, needs),
    available: byID.get(AVAILABLE_TO_BUDGET)?.Balance ?? 0,
    envelopes: categories
      .filter(isBudgeted)
      .map((one) => byID.get(one.categoryID))
      .filter(Boolean),
  };
}
