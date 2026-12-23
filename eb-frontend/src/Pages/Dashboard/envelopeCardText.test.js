import { afterEach, expect, test, vi } from "vitest";
import {
  envelopeCardText,
  monthInWords,
  shareLeft,
  withGroupBalances,
} from "./envelopeCardText";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

const row = {
  categoryID: 5,
  Envelope: "Groceries",
  Balance: 461.41,
  Activity: -288.59,
};

test("an envelope shows what is left and what was spent", () => {
  expect(envelopeCardText(row, "this month")).toEqual({
    title: "Groceries",
    amount: "$461.41 left",
    details: "Spent $288.59 this month",
  });
});

test("an overspent envelope says how much it is over", () => {
  expect(envelopeCardText({ ...row, Balance: -6.88 }).amount).toBe("$6.88 over");
});

test("in privacy mode the amounts are hidden", () => {
  setPrivate(true);
  expect(envelopeCardText(row, "this month")).toEqual({
    title: "Groceries",
    amount: "$•••• left",
    details: "Spent $•••• this month",
  });
});

test("money coming in reads as received, and none as nothing spent", () => {
  expect(envelopeCardText({ ...row, Activity: 20 }, "this month").details).toBe("Received $20.00 this month");
  expect(envelopeCardText({ ...row, Activity: null }, "this month").details).toBe("Nothing spent this month");
});

test("the bar is the share of the month's money that is still there", () => {
  expect(shareLeft({ categoryID: 5, Balance: 75, Activity: -25 })).toBe(0.75);
  expect(shareLeft({ categoryID: 5, Balance: 100, Activity: null })).toBe(1);
  expect(shareLeft({ categoryID: 5, Balance: 100, Activity: 40 })).toBe(1);
  expect(shareLeft({ categoryID: 5, Balance: 0, Activity: -50 })).toBe(0);
});

test("there is no bar where it would say nothing", () => {
  expect(shareLeft({ categoryID: 5, Balance: -5, Activity: -50 })).toBeNull();
  expect(shareLeft({ categoryID: 5, Balance: 0, Activity: 0 })).toBeNull();
  expect(shareLeft({ categoryID: 1, Balance: 100, Activity: 0 })).toBeNull();
  expect(shareLeft({ header: true, Envelope: "Bills" })).toBeNull();
});

test("the month in words", () => {
  vi.useFakeTimers({ now: new Date(2022, 11, 20) });
  expect(monthInWords("2022-12-20")).toBe("this month");
  expect(monthInWords("2022-12")).toBe("this month");
  expect(monthInWords("2022-11")).toBe("in November 2022");
  vi.useRealTimers();
});

test("Available to Budget shows the month's income and what was budgeted out", () => {
  expect(
    envelopeCardText({
      categoryID: 1,
      Envelope: "Available to Budget",
      Balance: 1824.29,
      Activity: 4200,
      "Total Budgeted": -2960,
    }),
  ).toEqual({
    title: "Available to Budget",
    amount: "$1,824.29",
    details: "Income $4,200.00 · Budgeted $2,960.00",
  });
});

test("withGroupBalances totals each group's balances on its header row", () => {
  const rows = withGroupBalances([
    { categoryID: 1, Balance: 1000 },
    { header: true, Envelope: "Bills" },
    { Balance: 600 },
    { Balance: -40 },
    { header: true, Envelope: "Everyday" },
    { Balance: null },
  ]);
  expect(rows[1].groupBalance).toBe(560);
  expect(rows[4].groupBalance).toBe(0);
  expect(rows[0].groupBalance).toBeUndefined();
});
