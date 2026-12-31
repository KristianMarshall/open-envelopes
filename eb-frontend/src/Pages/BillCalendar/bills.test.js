import { DateTime } from "luxon";
import { expect, test } from "vitest";
import { billCalendar, total } from "./bills";

const NOW = DateTime.fromISO("2027-01-14T10:00:00");
const names = { 10: "Rent", 11: "Phone", 12: "Subscriptions" };
const vendorNames = { 1: "Landlord", 2: "Bell", 3: "Netflix", 4: "Spotify" };

let lastID = 100;
const spent = (date, vendorID, categoryID, amount, more) => ({
  transactionID: ++lastID,
  transactionDate: date,
  transactionAmt: -amount,
  categoryID,
  accountID: 1,
  vendorID,
  transactionMemo: null,
  transactionPending: 0,
  ...more,
});
// The same bill on that day of the last three months, `last` the newest
const monthly = (last, ...rest) =>
  [2, 1, 0].map((months) =>
    spent(DateTime.fromISO(last).minus({ months }).toISODate(), ...rest),
  );

function calendar(transactions, { balances = {}, ...more } = {}) {
  const categories = [
    // Every two weeks, on the 8th and the 22nd of January
    { categoryID: 1, categoryBudget: 2000, timeOpID: 3, payDate: "2026-12-11" },
    ...Object.entries(names).map(([id, categoryName]) => ({
      categoryID: Number(id),
      categoryName,
    })),
  ];
  const vendors = Object.entries(vendorNames).map(([id, vendorName]) => ({
    vendorID: Number(id),
    vendorName,
  }));
  return billCalendar(
    {
      transactions,
      accounts: [{ accountID: 1, startTransactionID: 1 }],
      accountMap: {},
      categories,
      categoryMap: Object.fromEntries(categories.map((one) => [one.categoryID, one])),
      vendors,
      vendorMap: Object.fromEntries(vendors.map((one) => [one.vendorID, one])),
      timeOptions: [{ timeOpID: 3, timeOpLength: 26 }],
      suggestionSettings: { daysAhead: 14, refusals: [] },
      isSuggesting: true,
      categoryBalances: Object.entries(balances).map(([id, Balance]) => ({
        categoryID: Number(id),
        Balance,
      })),
      ...more,
    },
    NOW,
  );
}

const until = (bills, day) =>
  bills
    .filter(({ date }) => date >= "2027-01-01" && date <= day)
    .map(({ date, name, state }) => `${date} ${name} ${state}`);

test("what repeats is paid, what is entered ahead is due, and the rest is expected", () => {
  const { bills } = calendar([
    ...monthly("2027-01-01", 1, 10, 1650),
    ...monthly("2026-12-20", 3, 12, 20.99),
    spent("2027-01-18", 2, 11, 65, { transactionPending: 1 }),
    spent("2027-01-05", 4, 12, 9), // once: not a bill
  ]);
  expect(until(bills, "2027-02-28")).toEqual([
    "2027-01-01 Landlord paid",
    "2027-01-18 Bell due",
    "2027-01-20 Netflix suggested",
    "2027-02-01 Landlord suggested",
    "2027-02-20 Netflix suggested",
  ]);
});

test("only the first of its kind can be answered", () => {
  const { bills } = calendar(monthly("2027-01-01", 1, 10, 1650));
  const suggested = bills.filter(({ state }) => state === "suggested");
  expect(suggested).toHaveLength(12);
  expect(suggested.map(({ isNext }) => isNext).indexOf(true)).toBe(0);
  expect(suggested.filter(({ isNext }) => isNext)).toHaveLength(1);
});

test("a year ahead, not the household's two weeks; nothing when they are off", () => {
  const bills = monthly("2027-01-01", 1, 10, 1650);
  const { bills: off } = calendar(bills, { isSuggesting: false });
  expect(off.map(({ state }) => state)).toEqual(["paid", "paid", "paid"]);
});

test("a starting balance and a transfer are no bills", () => {
  const { bills } = calendar([
    spent("2027-02-01", null, 10, 50, { transactionID: 1 }),
    spent("2027-02-01", null, 2, 50),
  ]);
  expect(bills).toEqual([]);
});

test("paydays are since the one entered, and the next one is after today", () => {
  const { paydays, nextPayday, readyBy } = calendar([]);
  expect(paydays.slice(0, 5).map(({ date }) => date)).toEqual([
    "2026-12-11",
    "2026-12-25",
    "2027-01-08",
    "2027-01-22",
    "2027-02-05",
  ]);
  expect([nextPayday, readyBy]).toEqual(["2027-01-22", "2027-01-22"]);
});

test("without paydays, the next two weeks count", () => {
  const { paydays, nextPayday, readyBy } = calendar([], {
    categories: [{ categoryID: 1, categoryBudget: 0, timeOpID: 3, payDate: null }],
  });
  expect([paydays, nextPayday, readyBy]).toEqual([[], null, "2027-01-28"]);
});

test("bills of one envelope take from it in turn, and are short before payday", () => {
  const { bills } = calendar(
    [
      ...monthly("2026-12-16", 4, 12, 12),
      ...monthly("2026-12-20", 3, 12, 20),
      ...monthly("2026-12-25", 2, 12, 5),
    ],
    { balances: { 12: 15 } },
  );
  const next = bills.filter(({ isNext }) => isNext);
  expect(next.map(({ name, ready, short }) => [name, ready, short])).toEqual([
    ["Spotify", 12, 0],
    ["Netflix", 3, 17],
    ["Bell", 0, 0], // after payday, which fills the envelope
  ]);
});

test("an entered bill is off its envelope's balance already", () => {
  const phone = spent("2027-01-18", 2, 11, 65, { transactionPending: 1 });
  const of = (balance) =>
    calendar([phone], { balances: { 11: balance } }).bills[0];
  expect(of(0)).toMatchObject({ ready: 65, short: 0 });
  expect(of(-24)).toMatchObject({ ready: 41, short: 24 });
});

test("a total is in cents", () => {
  expect(total([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3);
});
