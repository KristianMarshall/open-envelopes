import { expect, test } from "vitest";
import { fundedText, transactionsOfMonth } from "./envelopeMonth";

const one = (transactionID, transactionDate, categoryID = 5) => ({
  transactionID,
  transactionDate,
  categoryID,
});

test("lists the envelope's transactions of the month, newest first", () => {
  const all = [
    one(1, "2022-11-30"),
    one(2, "2022-12-01"),
    one(3, "2022-12-19"),
    one(4, "2022-12-19"),
    one(5, "2022-12-10", 6),
    one(6, "2023-01-01"),
  ];
  for (const endDate of ["2022-12-20", "2022-12"])
    expect(
      transactionsOfMonth(all, 5, endDate).map((row) => row.transactionID),
    ).toEqual([4, 3, 2]);
  expect(
    transactionsOfMonth(all, 5, "2023-01", 3).map((row) => row.transactionID),
  ).toEqual([6, 4, 3, 2, 1]);
});

test("says how much of the monthly budget was moved in", () => {
  const row = { categoryBudget: 1200, timeOpLength: 1, "Total Budgeted": 50 };
  expect(fundedText(row)).toBe("$50.00 of its $100.00 budget moved in");
  expect(fundedText({ ...row, "Total Budgeted": null })).toBe(
    "$0.00 of its $100.00 budget moved in",
  );
  expect(fundedText({ ...row, categoryBudget: 0 })).toBeNull();
});
