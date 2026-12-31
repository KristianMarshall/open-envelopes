// The bill calendar's bills (docs/code/bill-calendar.md): the ones paid, the
// ones entered ahead, and the ones suggestTransactions expects, with what
// their envelopes hold for them. Pure. Dates are ISO days ("2027-01-15").
import { paydaysBetween } from "../../utils/paydays";
import {
  payOf,
  repeatingIDs,
  suggestTransactions,
  suggestionRow,
} from "../Transactions/suggestions";
import { transactionCardText } from "../Transactions/transactionCardText";
import { ACCOUNT_TRANSFER } from "../Transactions/transactionForm";

// How far back paydays are shown, and how far ahead anything is
const YEAR = { years: 1 };
// Without paydays in Budget Config: until when an envelope should be ready
const NO_PAYDAY = { days: 14 };

const cents = (amount) => Math.round(amount * 100) / 100;

export const total = (bills) =>
  cents(bills.reduce((sum, { amount }) => sum + amount, 0));

/**
 * @param {object} data - the page's loader data
 * @param {import("luxon").DateTime} now
 * @returns {{ bills: object[], paydays: object[], nextPayday: string|null,
 *   readyBy: string }} both by date. A bill is `{ id, date, name, amount,
 *   state, envelope, categoryID }`, its amount above 0 and its `state` "paid",
 *   "due" (entered ahead) or "suggested". One still to pay has `ready`, what
 *   its envelope holds for it, and `short`, what the envelope lacks by then,
 *   for one before `readyBy` (the next payday, or two weeks from now). A
 *   suggested one has `row` (suggestions.js), `varies`, and `isNext` for the
 *   first of its kind, the one that can be answered
 */
export function billCalendar(data, now) {
  const { transactions, accounts, categoryMap, isSuggesting } = data;
  const today = now.toISODate();
  const lastDay = now.plus(YEAR);

  const pay = payOf(data.categories, data.timeOptions);
  const paydays = pay
    ? paydaysBetween(pay, now.startOf("day").minus(YEAR), lastDay)
        .map((day) => day.toISODate())
        .filter((date) => date >= pay.payDate.slice(0, 10))
        .map((date) => ({
          id: `payday ${date}`,
          date,
          name: "Payday",
          amount: pay.categoryBudget,
          state: "payday",
        }))
    : [];
  const nextPayday = paydays.find(({ date }) => date > today)?.date ?? null;
  const readyBy = nextPayday ?? now.plus(NO_PAYDAY).toISODate();

  const billOf = (row, state) => ({
    date: row.transactionDate.slice(0, 10),
    name: transactionCardText(row, data).title,
    amount: -row.transactionAmt,
    state,
    envelope: categoryMap[row.categoryID]?.categoryName,
    categoryID: row.categoryID,
  });

  const repeats = repeatingIDs(transactions, accounts);
  const starts = new Set(accounts.map((one) => one.startTransactionID));
  const ends = new Set(accounts.map((one) => one.endTransactionID));
  const paid = [];
  const due = [];
  for (const row of transactions) {
    const id = row.transactionID;
    if (!(row.transactionAmt < 0) || row.categoryID === ACCOUNT_TRANSFER)
      continue;
    if (starts.has(id) || ends.has(id)) continue;
    // Anything entered for a later day is a bill to come; of the past, only
    // what comes back by itself
    if (row.transactionDate.slice(0, 10) > today)
      due.push({ id, ...billOf(row, "due") });
    else if (repeats.has(id)) paid.push({ id, ...billOf(row, "paid") });
  }

  const suggested = suggestTransactions(transactions, {
    ...data,
    refusals: data.suggestionSettings.refusals,
    daysAhead: isSuggesting ? Math.round(lastDay.diff(now, "days").days) : 0,
    everyDate: true,
    now,
  })
    .filter((one) => one.transactionAmt < 0)
    .map((one, index, all) => {
      const row = suggestionRow(one);
      return {
        id: row.gridRowID,
        ...billOf(row, "suggested"),
        row,
        varies: one.varies,
        isNext: all.findIndex(({ key }) => key === one.key) === index,
      };
    });

  return {
    bills: [
      ...paid,
      ...withEnvelopes(
        byDate([...due, ...suggested]),
        data.categoryBalances,
        readyBy,
      ),
    ],
    paydays,
    nextPayday,
    readyBy,
  };
}

const byDate = (bills) =>
  bills.toSorted((a, b) => a.date.localeCompare(b.date));

/**
 * Pays the bills, by date, from what their envelopes hold. A balance has the
 * entered ones off already, whatever their date, so they are put back first.
 */
function withEnvelopes(bills, balances, readyBy) {
  const held = new Map(balances.map((one) => [one.categoryID, one.Balance ?? 0]));
  const add = (id, amount) => held.set(id, cents((held.get(id) ?? 0) + amount));
  for (const { state, categoryID, amount } of bills)
    if (state === "due") add(categoryID, amount);
  return bills.map((bill) => {
    const before = held.get(bill.categoryID) ?? 0;
    add(bill.categoryID, -bill.amount);
    const left = held.get(bill.categoryID);
    return {
      ...bill,
      ready: Math.min(Math.max(before, 0), bill.amount),
      short: bill.date < readyBy && left < 0 ? -left : 0,
    };
  });
}
