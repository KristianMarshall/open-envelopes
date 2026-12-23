import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DateTime } from "luxon";
import { fillPlan, receivedNow } from "./payday";

beforeEach(() => vi.useFakeTimers({ now: new Date(2022, 11, 20) }));
afterEach(() => vi.useRealTimers());

const paycheque = {
  categoryID: 1,
  transactionAmt: 2100,
  transactionDate: "2022-12-20",
};

test("money into Available to Budget this month is a paycheque", () => {
  expect(receivedNow([paycheque])).toBe(2100);
  expect(receivedNow([{ ...paycheque, transactionDate: DateTime.now() }])).toBe(
    2100,
  );
});

test("other transactions aren't", () => {
  expect(
    receivedNow([
      { ...paycheque, transactionAmt: -20 },
      { ...paycheque, categoryID: 5 },
      { ...paycheque, transactionDate: "2022-11-25" },
    ]),
  ).toBe(0);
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
