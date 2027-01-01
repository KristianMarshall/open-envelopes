import { expect, test } from "vitest";
import { DateTime } from "luxon";
import { buildHousehold } from "./household";
import { autoTransfers, dashboard } from "./answers";
import { loanStatus } from "../utils/loan";

const TODAY = "2022-12-20";

test("the same day gives the same household", () => {
  expect(buildHousehold(TODAY)).toEqual(buildHousehold(TODAY));
});

test("everything is dated from 13 months ago up to today", () => {
  const db = buildHousehold(TODAY);
  const dates = [
    ...db.transaction.map((row) => row.transactionDate),
    ...db.categoryTransfer.map((row) => row.catTranDate),
    ...db.netWorth.map((row) => row.netWorthDate),
  ].sort();
  expect(dates[0]).toBe("2021-11-01");
  expect(dates.at(-1) <= TODAY).toBe(true);
  expect(db.transaction.length).toBeGreaterThan(500);
});

test("no envelope ends a finished month overspent", () => {
  const db = buildHousehold(TODAY);
  for (let end = DateTime.fromISO("2021-11-30"); end < DateTime.fromISO(TODAY); end = end.plus({ months: 1 }).endOf("month")) {
    const [, envelopes] = dashboard(db, end.toISODate());
    for (const envelope of envelopes)
      if (envelope.categoryID > 2) expect(envelope.Balance ?? 0, `${envelope.Envelope} ${end.toISODate()}`).toBeGreaterThanOrEqual(0);
  }
});

test("this month looks like a household that is doing fine: at most two envelopes overspent", () => {
  const [, envelopes] = dashboard(buildHousehold(TODAY), TODAY);
  expect(envelopes.filter((envelope) => envelope.Balance < 0).length).toBeLessThanOrEqual(2);
});

test("the month's first paycheque is given out, and Got Paid still has the second half", () => {
  const db = buildHousehold(TODAY);
  const paycheques = db.transaction.filter((row) => row.transactionMemo === "Paycheque");
  const latest = paycheques.at(-1).transactionDate;
  expect(db.categoryTransfer.some((row) => row.catTranDate === latest)).toBe(true);
  expect(autoTransfers(db, TODAY).length).toBeGreaterThan(0);
});

test("Got Paid has something to give out at the end of any month, after its last paycheque", () => {
  for (let month = 1; month <= 24; month++) {
    const day = DateTime.fromISO("2026-12-01").plus({ months: month }).minus({ days: 1 }).toISODate();
    expect(autoTransfers(buildHousehold(day), day).length, day).toBeGreaterThan(0);
  }
});

test("a formula's stored budget is what it works out to", () => {
  const db = buildHousehold(TODAY);
  const formulas = db.category.filter((row) => row.categoryBudgetFormula);
  expect(formulas.length).toBeGreaterThan(0);
  for (const row of formulas) {
    const result = row.categoryBudgetFormula
      .slice(1)
      .split("*")
      .reduce((product, factor) => product * Number(factor), 1);
    expect(result).toBe(row.categoryBudget);
  }
});

test("the car's loan was checked once since it was set up, by a few dollars", () => {
  const db = buildHousehold(TODAY);
  const [loan] = db.loan;
  const entries = db.netWorth.filter((entry) => entry.netWorthCatID === loan.netWorthCatID);
  expect(entries.map((entry) => entry.netWorthDate)).toEqual(["2021-11-30", "2022-08-31"]);
  const { owed } = loanStatus(loan, entries.slice(0, 1), entries[1].netWorthDate);
  expect(owed + entries[1].netWorthAmt).toBeCloseTo(3.17);
});
