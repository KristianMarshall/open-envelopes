import { describe, expect, test } from "vitest";
import {
  accountMove,
  lastAccount,
  RECEIVED,
  savedText,
  signedAmount,
  SPENT,
  usualEnvelope,
} from "./transactionForm";

const transactions = [
  {
    transactionID: 1,
    transactionDate: "2022-12-01",
    transactionAmt: -20,
    categoryID: 5,
    vendorID: 1,
    accountID: 1,
  },
  {
    transactionID: 2,
    transactionDate: "2022-12-10",
    transactionAmt: -30,
    categoryID: 6,
    vendorID: 1,
    accountID: 4,
  },
  {
    transactionID: 3,
    transactionDate: "2022-12-05",
    transactionAmt: -40,
    categoryID: 7,
    vendorID: 1,
    accountID: 1,
  },
  // A refund and a move between accounts say nothing about where one spends
  {
    transactionID: 4,
    transactionDate: "2022-12-12",
    transactionAmt: 15,
    categoryID: 1,
    vendorID: 1,
    accountID: 1,
  },
  {
    transactionID: 5,
    transactionDate: "2022-12-13",
    transactionAmt: -99,
    categoryID: 2,
    vendorID: 1,
    accountID: 2,
  },
];

test("the kind says the sign, whichever was typed", () => {
  expect(signedAmount(SPENT, 45)).toBe(-45);
  expect(signedAmount(SPENT, -45)).toBe(-45);
  expect(signedAmount(RECEIVED, -45)).toBe(45);
});

describe("usualEnvelope", () => {
  test("is the one of the vendor's newest purchase", () => {
    expect(usualEnvelope(transactions, 1)).toBe(6);
  });
  test("is none for a new vendor or no vendor", () => {
    expect(usualEnvelope(transactions, 9)).toBeNull();
    expect(usualEnvelope(transactions, null)).toBeNull();
  });
});

describe("lastAccount", () => {
  const accounts = [{ accountID: 1 }, { accountID: 2 }, { accountID: 4 }];
  test("is the account of the newest transaction", () => {
    expect(lastAccount(transactions, accounts)).toBe(1);
  });
  test("skips a closed account", () => {
    expect(
      lastAccount(transactions, [{ accountID: 2 }, { accountID: 4 }]),
    ).toBe(4);
  });
  test("without transactions, is the only account or none", () => {
    expect(lastAccount([], [{ accountID: 3 }])).toBe(3);
    expect(lastAccount([], accounts)).toBeNull();
  });
});

test("savedText says what the envelope has left, or is over by", () => {
  const saved = (balance, amount) =>
    savedText({ envelope: "Gas", balance, amount });
  expect(saved(100, -45)).toBe("Saved. Gas has $55.00 left.");
  expect(saved(40, -45)).toBe("Saved. Gas is $5.00 over.");
  expect(saved(0.3, -0.3)).toBe("Saved. Gas has $0.00 left.");
  // An envelope whose balance isn't shown
  expect(saved(undefined, -45)).toBe("Saved.");
});

test("accountMove takes from one account and gives to the other", () => {
  const rows = accountMove({
    from: 1,
    to: 3,
    amount: 60,
    date: "2022-12-20",
    memo: "ATM",
  });
  expect(
    rows.map((row) => [row.accountID, row.transactionAmt, row.categoryID]),
  ).toEqual([
    [1, -60, 2],
    [3, 60, 2],
  ]);
});
