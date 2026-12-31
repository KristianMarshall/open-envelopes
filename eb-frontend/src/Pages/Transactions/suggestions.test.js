import { describe, expect, test } from "vitest";
import { DateTime } from "luxon";
import {
  repeatingIDs,
  suggestTransactions,
  suggestionRow,
  suggestionText,
} from "./suggestions";

const budget = {
  accounts: [
    { accountID: 1, startTransactionID: null, endTransactionID: null },
    { accountID: 2, startTransactionID: null, endTransactionID: 999 },
  ],
  categories: [
    { categoryID: 1, timeOpID: 3, categoryBudget: 2000, payDate: null },
    { categoryID: 2 },
    { categoryID: 3 },
    { categoryID: 4 },
    { categoryID: 5, categoryDeleted: 1 },
  ],
  vendors: [
    { vendorID: 1, vendorDeleted: 0 },
    { vendorID: 2, vendorDeleted: 0 },
    { vendorID: 3, vendorDeleted: 1 },
  ],
  timeOptions: [
    { timeOpID: 2, timeOpLength: 12 },
    { timeOpID: 3, timeOpLength: 26 },
  ],
  refusals: [],
  daysAhead: 14,
};
let nextID = 1;
// `history("2026-01-05 -80", ...)`: a date and an amount for each
const history = (values, ...payments) =>
  payments.map((payment) => {
    const [transactionDate, amount] = payment.split(" ");
    return {
      transactionID: nextID++,
      transactionDate,
      transactionAmt: Number(amount),
      categoryID: 3,
      accountID: 1,
      vendorID: 1,
      transactionMemo: null,
      transactionPending: 0,
      ...values,
    };
  });
const suggest = (rows, today, options) =>
  suggestTransactions(rows, {
    ...budget,
    now: DateTime.fromISO(`${today}T09:00`),
    ...options,
  });
const said = (rows, today, options) =>
  suggest(rows, today, options).map(
    (one) => `${one.transactionDate} ${one.transactionAmt} ${one.reason}`,
  );

const internet = history(
  {},
  "2026-01-05 -80",
  "2026-02-05 -80",
  "2026-03-06 -80",
  "2026-04-05 -80",
);

describe("what comes back", () => {
  test("a monthly bill, from two weeks ahead", () => {
    expect(said(internet, "2026-04-20")).toEqual([]);
    expect(said(internet, "2026-04-21")).toEqual([
      "2026-05-05 -80 Every month",
    ]);
    expect(suggest(internet, "2026-04-21")[0]).toMatchObject({
      categoryID: 3,
      accountID: 1,
      vendorID: 1,
      varies: false,
    });
  });

  test("as far ahead as the household chose, or not at all", () => {
    expect(said(internet, "2026-04-06", { daysAhead: 30 })).toHaveLength(1);
    expect(said(internet, "2026-05-01", { daysAhead: 7 })).toHaveLength(1);
    expect(said(internet, "2026-05-01", { daysAhead: 0 })).toEqual([]);
  });

  test("two of a monthly one aren't a rhythm", () => {
    expect(said(internet.slice(0, 2), "2026-03-01")).toEqual([]);
  });

  test("a yearly bill after two, whose amount went up a little", () => {
    const insurance = history({}, "2024-11-12 -940", "2025-11-12 -1012.5");
    expect(said(insurance, "2026-11-01")).toEqual([
      "2026-11-12 -1012.5 Every year",
    ]);
  });

  test("a yearly bill that jumped takes three", () => {
    const jumped = history(
      {},
      "2023-11-10 -600",
      "2024-11-12 -940",
      "2025-11-12 -1500",
    );
    expect(said(jumped.slice(1), "2026-11-01")).toEqual([]);
    expect(suggest(jumped, "2026-11-01")).toMatchObject([
      { transactionDate: "2026-11-12", transactionAmt: -1500, varies: true },
    ]);
  });

  test("hydro: another amount every time, monthly and every two months", () => {
    const monthly = history(
      {},
      "2026-01-14 -212.40",
      "2026-02-13 -231.18",
      "2026-03-16 -164.02",
      "2026-04-14 -98.77",
      "2026-05-14 -61.35",
    );
    expect(said(monthly, "2026-06-05")).toEqual([
      "2026-06-14 -61.35 Every month",
    ]);
    expect(suggest(monthly, "2026-06-05")[0].varies).toBe(true);
    const everyTwo = history(
      {},
      "2025-10-20 -118",
      "2025-12-19 -240.5",
      "2026-02-20 -388.1",
      "2026-04-21 -205",
    );
    expect(said(everyTwo, "2026-06-15")).toEqual([
      "2026-06-20 -205 Every 2 months",
    ]);
  });

  test("a bill three and six months apart", () => {
    const water = history(
      {},
      "2025-09-30 -90",
      "2025-12-30 -92",
      "2026-03-31 -91",
    );
    expect(said(water, "2026-06-25")).toEqual([
      "2026-06-30 -91 Every 3 months",
    ]);
    const car = history(
      {},
      "2025-01-15 -400",
      "2025-07-15 -400",
      "2026-01-16 -400",
    );
    expect(said(car, "2026-07-10")).toEqual(["2026-07-15 -400 Every 6 months"]);
  });

  test("weekly and every two weeks", () => {
    const lessons = history(
      {},
      "2026-03-03 -25",
      "2026-03-10 -25",
      "2026-03-17 -25",
    );
    expect(said(lessons, "2026-03-18")).toEqual(["2026-03-24 -25 Every week"]);
    const daycare = history(
      {},
      "2026-03-06 -300",
      "2026-03-20 -300",
      "2026-04-02 -300",
    );
    expect(said(daycare, "2026-04-05")).toEqual([
      "2026-04-16 -300 Every 2 weeks",
    ]);
  });

  test("a month's last day", () => {
    const rent = history(
      {},
      "2025-12-31 -900",
      "2026-01-31 -900",
      "2026-02-28 -900",
    );
    expect(said(rent, "2026-03-20")).toEqual(["2026-03-31 -900 Every month"]);
    const around = history(
      {},
      "2025-12-31 -900",
      "2026-02-01 -900",
      "2026-03-01 -900",
    );
    expect(said(around, "2026-03-25")).toEqual(["2026-04-01 -900 Every month"]);
  });

  test("rent with no vendor, whose memo names the month", () => {
    const rent = [
      ...history(
        { vendorID: null, transactionMemo: "January rent" },
        "2026-01-01 -1200",
      ),
      ...history(
        { vendorID: null, transactionMemo: "February rent" },
        "2026-02-01 -1200",
      ),
      ...history(
        { vendorID: null, transactionMemo: "March rent" },
        "2026-03-01 -1200",
      ),
    ];
    expect(suggest(rent, "2026-03-25")).toMatchObject([
      { transactionDate: "2026-04-01", transactionMemo: "April rent" },
    ]);
  });

  test("one bill split over two envelopes, and two parts in one", () => {
    const parts = internet.flatMap((row) => [
      { ...row, transactionAmt: -30 },
      { ...row, transactionID: nextID++, transactionAmt: -50, categoryID: 4 },
      { ...row, transactionID: nextID++, transactionAmt: -5 },
    ]);
    expect(said(parts, "2026-05-01")).toEqual([
      "2026-05-05 -35 Every month",
      "2026-05-05 -50 Every month",
    ]);
  });

  test("a subscription among other purchases at the same vendor", () => {
    const shop = [
      ...history(
        {},
        "2026-01-08 -9.99",
        "2026-02-08 -9.99",
        "2026-03-08 -9.99",
      ),
      ...history(
        {},
        "2026-01-11 -34.2",
        "2026-01-29 -112",
        "2026-02-10 -18.75",
        "2026-03-12 -61",
      ),
    ];
    expect(said(shop, "2026-04-01")).toEqual(["2026-04-08 -9.99 Every month"]);
  });

  test("one payment that came late doesn't end it", () => {
    const late = history(
      {},
      "2026-01-05 -80",
      "2026-02-16 -80",
      "2026-03-15 -80",
      "2026-04-14 -80",
    );
    expect(said(late, "2026-05-10")).toEqual(["2026-05-15 -80 Every month"]);
  });
});

describe("what doesn't", () => {
  test("groceries, however regular", () => {
    const weekly = history(
      {},
      ..."132.45 88.2 141.07 109.93 155.6 126.34"
        .split(" ")
        .map(
          (amount, week) =>
            `2026-03-${String(1 + week * 5).padStart(2, "0")} -${amount}`,
        ),
    );
    expect(said(weekly, "2026-03-28")).toEqual([]);
    const saturdays = history(
      {},
      "2026-03-07 -132",
      "2026-03-14 -88",
      "2026-03-21 -141",
      "2026-03-28 -109",
      "2026-04-04 -155",
    );
    expect(said(saturdays, "2026-04-05")).toEqual([]);
  });

  test("restaurants, now and then", () => {
    const now = history(
      {},
      "2026-01-16 -54.3",
      "2026-02-21 -38.75",
      "2026-03-18 -61.4",
      "2026-04-19 -42.18",
    );
    expect(said(now, "2026-05-10")).toEqual([]);
  });

  test("account transfers, starting balances, closed accounts and deleted ones", () => {
    const as = (values) => internet.map((row) => ({ ...row, ...values }));
    for (const values of [
      { categoryID: 2 },
      { categoryID: 5 },
      { accountID: 2 },
      { vendorID: 3 },
    ])
      expect(said(as(values), "2026-05-01")).toEqual([]);
    const accounts = [
      { ...budget.accounts[0], startTransactionID: internet[3].transactionID },
    ];
    expect(said(internet.slice(1), "2026-05-01", { accounts })).toEqual([]);
  });

  test("a bill that stopped", () => {
    // Expected on May 5: it stays a week, then June's comes, then nothing
    expect(said(internet, "2026-05-12")).toEqual([
      "2026-05-05 -80 Every month",
    ]);
    expect(said(internet, "2026-05-13")).toEqual([]);
    expect(said(internet, "2026-05-25")).toEqual([
      "2026-06-05 -80 Every month",
    ]);
    expect(said(internet, "2026-06-25")).toEqual([]);
    expect(said(internet, "2026-08-01")).toEqual([]);
  });

  test("one that is entered already, also a little early or without its vendor", () => {
    const entered = (values) => [
      ...internet,
      ...history(values, "2026-05-03 -80"),
    ];
    for (const values of [
      { transactionPending: 1 },
      { categoryID: 4 },
      { vendorID: null, categoryID: 4 },
    ])
      expect(said(entered(values), "2026-05-01")).toEqual([]);
    // Another vendor's bill of the same amount is another bill
    expect(said(entered({ vendorID: 2 }), "2026-05-01")).toHaveLength(1);
  });
});

describe("what was refused", () => {
  const [{ key }] = suggest(internet, "2026-05-01");
  const refuse = (suggestionDate) => ({
    refusals: [{ suggestionKey: key, suggestionDate }],
  });

  test("one date: the next one is suggested in its time", () => {
    expect(said(internet, "2026-05-01", refuse("2026-05-05"))).toEqual([]);
    expect(said(internet, "2026-05-25", refuse("2026-05-05"))).toEqual([
      "2026-06-05 -80 Every month",
    ]);
  });

  test("never: also after more of them", () => {
    const more = [...internet, ...history({}, "2026-05-05 -85")];
    expect(said(more, "2026-06-01", refuse(null))).toEqual([]);
  });
});

describe("the pay", () => {
  const pay = history(
    { categoryID: 1, vendorID: null, transactionMemo: "Paycheque" },
    "2026-03-06 2000",
    "2026-03-20 2000",
    "2026-04-02 2050",
  );
  const paydays = {
    categories: [
      { ...budget.categories[0], payDate: "2026-03-06" },
      ...budget.categories.slice(1),
    ],
  };

  test("comes from the paydays when they are set", () => {
    expect(said(pay, "2026-04-05", paydays)).toEqual([
      "2026-04-17 2050 Payday",
    ]);
    // Without them, from the dates it came on
    expect(said(pay, "2026-04-05")).toEqual(["2026-04-16 2050 Every 2 weeks"]);
  });

  test("once: not beside its own rhythm, and not when it is entered", () => {
    const entered = [
      ...pay,
      ...history(
        { categoryID: 1, vendorID: null, transactionPending: 1 },
        "2026-04-17 2050",
      ),
    ];
    expect(said(entered, "2026-04-05", paydays)).toEqual([]);
  });

  test("a second person's pay keeps its own rhythm", () => {
    const other = history(
      { categoryID: 1, vendorID: 2 },
      "2026-03-12 1500",
      "2026-03-26 1500",
      "2026-04-09 1500",
    );
    expect(said([...pay, ...other], "2026-04-12", paydays)).toEqual([
      "2026-04-17 2050 Payday",
      "2026-04-23 1500 Every 2 weeks",
    ]);
  });
});

test("dates picked in the grid count like the server's", () => {
  const picked = internet.map((row) => ({
    ...row,
    transactionDate: DateTime.fromISO(`${row.transactionDate}T18:30`),
  }));
  expect(said(picked, "2026-05-01")).toEqual(["2026-05-05 -80 Every month"]);
});

test("a suggestion's row says why, and holds the transaction it becomes", () => {
  const values = {
    transactionDate: "2027-01-01",
    transactionAmt: -1650,
    categoryID: 3,
    accountID: 1,
    vendorID: null,
    transactionMemo: "January rent",
  };
  const row = suggestionRow({
    ...values,
    key: "mrent:c3:a1:-",
    reason: "Every month",
    varies: true,
  });
  expect(row).toMatchObject({ ...values, transactionPending: 0 });
  expect(row.suggestion.transaction).toEqual({
    ...values,
    transactionPending: 1,
  });
  expect(suggestionText(row)).toBe(
    "Every month · amount varies · January rent",
  );
});

describe("for the bill calendar", () => {
  test("every date of a bill, without the ones refused", () => {
    const [{ key }] = suggest(internet, "2026-04-21");
    expect(
      said(internet, "2026-04-21", {
        everyDate: true,
        daysAhead: 90,
        refusals: [{ suggestionKey: key, suggestionDate: "2026-06-05" }],
      }),
    ).toEqual(["2026-05-05 -80 Every month", "2026-07-05 -80 Every month"]);
  });

  test("none of a bill that stopped", () => {
    expect(
      said(internet, "2026-06-20", { everyDate: true, daysAhead: 90 }),
    ).toEqual([]);
  });

  test("which past ones repeat: not two a year apart", () => {
    const once = history({ vendorID: 2 }, "2026-02-01 -9", "2026-02-20 -30");
    const yearly = history({ categoryID: 4 }, "2025-04-01 -60", "2026-04-01 -60");
    expect(
      repeatingIDs([...once, ...internet, ...yearly], budget.accounts),
    ).toEqual(new Set(internet.map((one) => one.transactionID)));
  });
});
