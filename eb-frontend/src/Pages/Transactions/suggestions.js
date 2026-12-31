// Finds what comes back by itself in the past transactions (bills,
// subscriptions, the pay) and suggests the next one of each. Pure; the reasons
// are in docs/features/suggested-transactions.md.
//
// Transactions are put in groups (same vendor, or memo without one, same
// envelope and account, money in and out apart). A group whose dates keep to a
// rhythm gets one suggestion: its next date, with the latest amount.
import { DateTime } from "luxon";
import { isPaySetUp, paydaysBetween } from "../../utils/paydays";
import { isLikePay } from "../CatTransfer/payday";
import { placeKey } from "./Import/placeName";
import { ACCOUNT_TRANSFER, AVAILABLE_TO_BUDGET } from "./transactionForm";

// The pay, whose dates come from Budget Config's paydays when they are set
const PAY_KEY = "pay";

// `slack`: how many days off a date may be. `needs`: how many transactions
// make it a rhythm. `late`: how many days a suggestion stays after its date
const RHYTHMS = [
  { text: "Every week", days: 7, slack: 1, needs: 3, late: 3 },
  { text: "Every 2 weeks", days: 14, slack: 2, needs: 3, late: 7 },
  { text: "Every month", months: 1, slack: 4, needs: 3, late: 7 },
  { text: "Every 2 months", months: 2, slack: 6, needs: 3, late: 7 },
  { text: "Every 3 months", months: 3, slack: 8, needs: 3, late: 7 },
  { text: "Every 6 months", months: 6, slack: 10, needs: 3, late: 7 },
  { text: "Every year", months: 12, slack: 15, needs: 2, late: 7 },
];
// How many of a group's newest dates are looked at; one of them may be off
const RECENT = 6;
// A date passed twice without a transaction: it has stopped
const MAX_MISSED = 2;
// How far from a payday the pay can come, and how long it is waited for
const PAY_SLACK = 3;
const PAY_LATE = 7;

const MONTH_NAMES =
  /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/g;

// Dates are counted in days here: a year's worth of them is compared at once
const DAY = 24 * 60 * 60 * 1000;
const toDay = (date) =>
  Date.parse(DateTime.isDateTime(date) ? date.toISODate() : date.slice(0, 10)) /
  DAY;
const toISODate = (day) => new Date(day * DAY).toISOString().slice(0, 10);
const dayOfMonth = (day) => new Date(day * DAY).getUTCDate();

/** `months` later, on day `on` of the month or its last */
function addMonths(day, months, on = dayOfMonth(day)) {
  const date = new Date(day * DAY);
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), month + 1, 0));
  return (
    Date.UTC(date.getUTCFullYear(), month, Math.min(on, lastDay.getUTCDate())) /
    DAY
  );
}

const oneLater = (day, { days, months }) =>
  days ? day + days : addMonths(day, months);

const isSteady = (amounts) => {
  const sizes = amounts.map(Math.abs);
  return Math.max(...sizes) <= Math.min(...sizes) * 1.25;
};

const cents = (amount) => Math.round(amount * 100) / 100;

function groupBy(list, keyOf) {
  const groups = new Map();
  for (const one of list) {
    const key = keyOf(one);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(one);
  }
  return groups;
}

/** What a memo is about, whatever month it says: "November rent" is "rent" */
const memoKey = (memo) => {
  const key = placeKey(memo);
  return key.replace(MONTH_NAMES, " ").replace(/\s+/g, " ").trim() || key;
};

const partyOf = (row) =>
  row.vendorID ? `v${row.vendorID}` : `m${memoKey(row.transactionMemo)}`;

/** Whether two rows are money to (or from) the same one */
const sameParty = (a, b) => partyOf(a) === partyOf(b);

/** One entry per day, oldest first: the parts of a split are one payment */
function byDay(rows) {
  const days = new Map();
  for (const { day, row } of rows) {
    const one = days.get(day);
    days.set(day, {
      day,
      row,
      amount: cents((one?.amount ?? 0) + row.transactionAmt),
    });
  }
  return [...days.values()].sort((a, b) => a.day - b.day);
}

/** The rhythm these payments keep to: `{ rhythm, varies }`, or null */
function rhythmOf(payments) {
  const recent = payments.slice(-RECENT);
  for (const rhythm of RHYTHMS) {
    const fits = recent
      .slice(1)
      .map(
        ({ day }, index) =>
          Math.abs(day - oneLater(recent[index].day, rhythm)) <= rhythm.slack,
      );
    // Trailing: a rhythm that has just begun or changed doesn't count yet
    const newest = fits.length - 1 - fits.lastIndexOf(false);
    if (fits.filter((fit) => !fit).length > 1) continue;
    if (newest + 1 < rhythm.needs) continue;
    const isVarying = !isSteady(
      recent.slice(-rhythm.needs).map(({ amount }) => amount),
    );
    if (!isVarying) return { rhythm, varies: false };
    // A bill can be another amount every time (hydro); what is bought every
    // week or two (groceries) isn't a bill. One more date makes up for it
    if (rhythm.months && newest + 1 > rhythm.needs)
      return { rhythm, varies: true };
  }
  return null;
}

/** The day of the month it usually comes: a weekend moves it now and then */
function usualDay(payments) {
  const days = payments
    .slice(-RECENT)
    .map(({ day }) => dayOfMonth(day))
    .sort((a, b) => a - b);
  return days[Math.floor(days.length / 2)];
}

/** The date `count` rhythms after the last payment */
function nextDay(payments, rhythm, count) {
  const last = payments.at(-1).day;
  if (rhythm.days) return last + rhythm.days * count;
  const from = addMonths(last, rhythm.months * count);
  const on = usualDay(payments);
  // Around the end of a month the usual day can be in the one beside it
  return [-1, 0, 1]
    .map((months) => addMonths(from, months, on))
    .reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a));
}

// "December rent" is "January rent" the next time
function memoFor(memo, lastDay, day) {
  const month = (of, format) =>
    DateTime.fromISO(toISODate(of), { locale: "en" }).toFormat(format);
  return ["MMMM", "MMM"].reduce(
    (text, format) =>
      text.replace(
        new RegExp(`\\b${month(lastDay, format)}\\b`),
        month(day, format),
      ),
    memo ?? "",
  );
}

/** Available to Budget as utils/paydays.js takes it; null without paydays */
export function payOf(categories, timeOptions) {
  const pay = categories.find((one) => one.categoryID === AVAILABLE_TO_BUDGET);
  const { timeOpLength } =
    timeOptions.find((one) => one.timeOpID === pay.timeOpID) ?? {};
  return pay.payDate && isPaySetUp({ ...pay, timeOpLength })
    ? { ...pay, timeOpLength }
    : null;
}

const paydaysNear = (pay, from, to) =>
  paydaysBetween(
    pay,
    DateTime.fromISO(toISODate(from)),
    DateTime.fromISO(toISODate(to)),
  ).map(toDay);

/** The newest paycheque: like the pay, and around a payday */
const latestPay = (rows, pay) =>
  rows
    .filter(
      ({ day, row }) =>
        row.categoryID === AVAILABLE_TO_BUDGET &&
        row.transactionAmt > 0 &&
        isLikePay(row.transactionAmt, pay.categoryBudget) &&
        paydaysNear(pay, day - PAY_SLACK, day + PAY_SLACK).length > 0,
    )
    .reduce((a, b) => (a && a.day >= b.day ? a : b), null);

// What of the budget can still be suggested
function usableIn({ accounts, categories, vendors }) {
  const ids = (list, idField, isOpen) =>
    new Set(list.filter(isOpen).map((one) => one[idField]));
  const open = ids(accounts, "accountID", (one) => !one.endTransactionID);
  const kept = ids(categories, "categoryID", (one) => !one.categoryDeleted);
  const known = ids(vendors, "vendorID", (one) => !one.vendorDeleted);
  return (row) =>
    open.has(row.accountID) &&
    kept.has(row.categoryID) &&
    (!row.vendorID || known.has(row.vendorID));
}

const groupKey = ({ row }) =>
  `${partyOf(row)}:c${row.categoryID}:a${row.accountID}:${row.transactionAmt > 0 ? "+" : "-"}`;

/**
 * The groups that keep to a rhythm: `{ key, group, payments, rhythm, varies }`,
 * `group` their rows and `payments` those by day
 */
function repeating(rows) {
  const found = [];
  for (const [key, group] of groupBy(rows, groupKey)) {
    const payments = byDay(group);
    const rhythm = rhythmOf(payments);
    if (rhythm) {
      found.push({ key, group, payments, ...rhythm });
      continue;
    }
    // A subscription among other purchases at the same vendor has its own
    // amount, always the same
    const amounts = groupBy(group, ({ row }) => row.transactionAmt);
    for (const [amount, same] of amounts) {
      if (same.length === group.length) continue;
      const own = byDay(same);
      const ownRhythm = rhythmOf(own);
      if (ownRhythm)
        found.push({
          key: `${key}:${amount}`,
          group: same,
          payments: own,
          ...ownRhythm,
        });
    }
  }
  return found;
}

/** The transactions that can repeat, with their day: no transfers or balances */
function rowsOf(transactions, accounts) {
  const balances = new Set(
    accounts.flatMap((one) => [one.startTransactionID, one.endTransactionID]),
  );
  return transactions
    .filter(
      (row) =>
        row.categoryID !== ACCOUNT_TRANSFER &&
        row.transactionAmt &&
        !balances.has(row.transactionID),
    )
    .map((row) => ({ day: toDay(row.transactionDate), row }));
}

/**
 * The IDs of the transactions that come back by themselves. Two a year apart
 * are enough to suggest a third, but not to call them a bill
 */
export const repeatingIDs = (transactions, accounts) =>
  new Set(
    repeating(rowsOf(transactions, accounts))
      .filter(({ payments }) => payments.length > 2)
      .flatMap(({ group }) => group.map(({ row }) => row.transactionID)),
  );

/**
 * @param {object[]} transactions - every saved one, pending ones too
 * @param {object} options
 * @param {object[]} options.accounts, options.categories, options.vendors -
 *   the Transactions loader's
 * @param {object[]} options.timeOptions - how often things come, for the pay
 * @param {{ suggestionKey: string, suggestionDate: string|null }[]}
 *   options.refusals - what was said no to: one date, or never (null)
 * @param {number} options.daysAhead - how far ahead to look; 0 is off
 * @param {boolean} [options.everyDate] - all the dates of a group until then,
 *   not only its next one (the bill calendar)
 * @param {DateTime} options.now
 * @returns {{ key: string, reason: string, varies: boolean,
 *   transactionDate: string, transactionAmt: number, categoryID: number,
 *   accountID: number, vendorID: number|null, transactionMemo: string|null
 *   }[]} at most one per group, unless `everyDate`
 */
export function suggestTransactions(
  transactions,
  {
    accounts,
    categories,
    vendors,
    timeOptions,
    refusals,
    daysAhead,
    everyDate = false,
    now,
  },
) {
  if (!daysAhead) return [];
  const today = toDay(now);
  const rows = rowsOf(transactions, accounts);

  const isRefused = (key, day, slack) =>
    refusals.some(
      ({ suggestionKey, suggestionDate }) =>
        suggestionKey === key &&
        (suggestionDate === null ||
          Math.abs(toDay(suggestionDate) - day) <= slack),
    );

  // Entered already, maybe under another envelope or without the vendor
  const isThere = (last, day, slack) =>
    rows.some(({ day: other, row }) => {
      if (Math.abs(other - day) > slack) return false;
      if (row.accountID !== last.row.accountID) return false;
      const amount = row.transactionAmt;
      if (amount > 0 !== last.amount > 0) return false;
      if (sameParty(row, last.row)) return isSteady([amount, last.amount]);
      return amount === last.amount && !(row.vendorID && last.row.vendorID);
    });

  const suggestion = (key, last, day, reason, varies) => ({
    key,
    reason,
    varies,
    transactionDate: toISODate(day),
    transactionAmt: last.amount,
    categoryID: last.row.categoryID,
    accountID: last.row.accountID,
    vendorID: last.row.vendorID ?? null,
    transactionMemo: memoFor(last.row.transactionMemo, last.day, day),
  });

  const isUsable = usableIn({ accounts, categories, vendors });
  const known = rows.filter(({ row }) => isUsable(row));
  const pay = payOf(categories, timeOptions);
  const paid = pay && latestPay(known, pay);
  const found = [];

  if (paid) {
    const payday = paydaysNear(pay, today - PAY_LATE, today + daysAhead).find(
      (day) =>
        day > paid.day + PAY_SLACK && !isRefused(PAY_KEY, day, PAY_SLACK),
    );
    const last = { ...paid, amount: paid.row.transactionAmt };
    if (payday) found.push(suggestion(PAY_KEY, last, payday, "Payday", false));
  }

  for (const { key, payments, rhythm, varies } of repeating(known)) {
    // The paydays said it
    if (paid && groupKey(paid) === groupKey(payments[0])) continue;
    const last = payments.at(-1);
    for (let count = 1; everyDate || count <= MAX_MISSED; count++) {
      const day = nextDay(payments, rhythm, count);
      if (day > today + daysAhead) break;
      if (day < today - rhythm.late) {
        if (count >= MAX_MISSED) break;
        continue;
      }
      if (isRefused(key, day, rhythm.slack)) continue;
      if (isThere(last, day, rhythm.slack)) continue;
      found.push(suggestion(key, last, day, rhythm.text, varies));
      if (!everyDate) break;
    }
  }
  return found;
}

/**
 * The table's row for a suggestion. Only these rows have a `suggestion`, whose
 * `transaction` is what it becomes when it is added.
 */
export const suggestionRow = ({ key, reason, varies, ...values }) => ({
  ...values,
  gridRowID: `suggested ${key} ${values.transactionDate} ${values.transactionAmt}`,
  transactionPending: 0,
  suggestion: {
    key,
    reason,
    varies,
    transaction: { ...values, transactionPending: 1 },
  },
});

/** Why it is suggested, and its memo, as the table's Memo column says it */
export const suggestionText = ({ suggestion, transactionMemo }) =>
  [
    suggestion.reason,
    suggestion.varies && "amount varies",
    transactionMemo,
  ]
    .filter(Boolean)
    .join(" · ");
