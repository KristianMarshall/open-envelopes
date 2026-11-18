import { expect, test } from "vitest";
import { importTitle } from "./importTitle";

test("shows the count, money in and out and the date range worked out from the rows", () => {
  const rows = [
    { date: "2022-11-17", amount: -2915.12 },
    { date: "2022-10-01", amount: 3000.1 },
    { date: "2022-10-15", amount: 240 },
  ];
  expect(importTitle("Import October", rows)).toBe(
    "Import October (3 transactions, $3,240.10 in, $2,915.12 out, Oct 1 to Nov 17)",
  );
});

test("one transaction on one day has no range", () => {
  expect(importTitle("Add a coffee", [{ date: "2022-12-19", amount: -4.5 }])).toBe(
    "Add a coffee (1 transaction, $0.00 in, $4.50 out, Dec 19)",
  );
});

test("sums in cents, so 0.1 + 0.2 comes out as $0.30", () => {
  const rows = [
    { date: "2022-12-19", amount: 0.1 },
    { date: "2022-12-19", amount: 0.2 },
  ];
  expect(importTitle("x", rows)).toContain("$0.30 in");
});
