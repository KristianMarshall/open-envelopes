import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DateTime } from "luxon";
import {
  extraPlan,
  fillPlan,
  isLikePay,
  moneyInNow,
  paydayQuestion,
  usualPay,
} from "./payday";

beforeEach(() => vi.useFakeTimers({ now: new Date(2022, 11, 20) }));
afterEach(() => vi.useRealTimers());

const paycheque = {
  categoryID: 1,
  transactionAmt: 2100,
  transactionDate: "2022-12-20",
};

test("money into Available to Budget this month may be a paycheque", () => {
  const typed = { ...paycheque, transactionDate: DateTime.now() };
  expect(
    moneyInNow([
      paycheque,
      typed,
      { ...paycheque, transactionAmt: -20 },
      { ...paycheque, categoryID: 5 },
      { ...paycheque, transactionDate: "2022-11-25" },
    ]),
  ).toEqual([paycheque, typed]);
});

const paid = (transactionDate, transactionAmt, transactionID = null) => ({
  ...paycheque,
  transactionDate,
  transactionAmt,
  transactionID,
});

test("gifts and one big month don't move the usual pay", () => {
  const history = [
    paid("2022-10-07", 2100),
    paid("2022-10-21", 2050),
    paid("2022-10-22", 40),
    paid("2022-11-04", 9000),
    paid("2022-12-02", 2150),
    paid("2022-12-20", 50),
  ];
  expect(usualPay(history, [])).toBe(2150);
});

test("a first month with only a gift doesn't make it the usual pay", () => {
  expect(usualPay([paid("2022-11-20", 50), paid("2022-12-02", 2100)], [])).toBe(
    2100,
  );
});

test("balances accounts started or ended with, and older money, aren't pay", () => {
  const history = [
    paid("2022-12-01", 17300, 1),
    paid("2022-12-03", 800, 2),
    paid("2022-06-30", 5000, 3),
  ];
  const accounts = [
    { startTransactionID: 1, endTransactionID: null },
    { startTransactionID: null, endTransactionID: 2 },
  ];
  expect(usualPay(history, accounts)).toBeNull();
});

test("like pay is half to double the usual one, or anything without a history", () => {
  expect(isLikePay(1050, 2100)).toBe(true);
  expect(isLikePay(4200, 2100)).toBe(true);
  expect(isLikePay(1049, 2100)).toBe(false);
  expect(isLikePay(4201, 2100)).toBe(false);
  expect(isLikePay(50, null)).toBe(true);
});

test("the plan names the envelopes and says what is left after", () => {
  expect(
    fillPlan(
      [
        { toCategoryID: 5, catTranAmt: 225.1 },
        { toCategoryID: 6, catTranAmt: 60.2 },
      ],
      [
        { categoryID: 1, categoryName: "Available to Budget", Balance: 300 },
        { categoryID: 5, categoryName: "Groceries", Balance: 0 },
        { categoryID: 6, categoryName: "Dining Out", Balance: -5 },
      ],
    ),
  ).toEqual({
    envelopes: [
      { categoryID: 5, name: "Groceries", amount: 225.1 },
      { categoryID: 6, name: "Dining Out", amount: 60.2 },
    ],
    total: 285.3,
    after: 14.7,
  });
});

const timeOptions = [
  { timeOpID: 2, timeOpName: "Monthly", timeOpLength: 12 },
  { timeOpID: 3, timeOpName: "Bi-Weekly", timeOpLength: 26 },
];
const household = (pay) => [
  {
    categoryID: 1,
    catGroupID: 1,
    categoryBudget: 2000,
    timeOpID: 3,
    payDate: null,
    payBonus: 0,
    payDateAsked: 0,
    ...pay,
  },
  { categoryID: 5, catGroupID: 3, categoryBudget: 4200, timeOpID: 2 },
  {
    categoryID: 6,
    catGroupID: 3,
    categoryBudget: 500,
    timeOpID: 2,
    categoryHidden: 1,
  },
];
const balances = [
  { categoryID: 1, categoryName: "Available to Budget", Balance: 2000 },
  { categoryID: 5, categoryName: "Bills", Balance: 4200 },
];

test("the regular payday is asked about once, for pay that comes a third time", () => {
  const paycheques = [paid("2022-12-16", 2000), paid("2022-12-02", 1900)];
  expect(paydayQuestion(paycheques, household(), timeOptions)).toMatchObject({
    pay: { payDate: "2022-12-16", timeOpLength: 26 },
    frequency: "Bi-Weekly",
    received: 2000,
  });
  for (const pay of [
    { payDate: "2022-12-02" },
    { payDateAsked: 1 },
    { categoryBudget: 0 },
    { timeOpID: 2 },
  ])
    expect(paydayQuestion(paycheques, household(pay), timeOptions)).toBeNull();
});

test("a third paycheque: what the coming months need of it, and the envelopes in use", () => {
  const tracked = household({ payDate: "2022-12-02" });
  // Paid on the 2nd, 16th and 30th; the next third one is June 30
  const plan = extraPlan(
    [paid("2022-12-30", 2000)],
    tracked,
    timeOptions,
    balances,
  );
  expect(plan.payday.toISODate()).toBe("2022-12-30");
  expect(plan.needs).toBe(4200);
  expect(plan.keep.until.toISODate()).toBe("2023-06-30");
  expect(plan.keep.amount).toBe(1200);
  expect(plan.available).toBe(2000);
  expect(plan.envelopes.map((one) => one.categoryName)).toEqual(["Bills"]);

  for (const [date, categories] of [
    ["2022-12-16", tracked],
    ["2022-12-30", household()],
  ])
    expect(
      extraPlan([paid(date, 2000)], categories, timeOptions, balances),
    ).toBeNull();
});
