import { afterEach, expect, test } from "vitest";
import { envelopeCardText, withGroupBalances } from "./envelopeCardText";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

const row = {
  categoryID: 5,
  Envelope: "Groceries",
  Balance: 461.41,
  Activity: -288.59,
  "Total Budgeted": 450,
  categoryBudget: 450,
  timeOpLength: 12,
};

test("an envelope shows what was spent and budgeted, of its monthly budget", () => {
  expect(envelopeCardText(row)).toEqual({
    title: "Groceries",
    details: "Spent $288.59 · Budgeted $450.00 of $450.00",
    progress: 1,
  });
});

test("in privacy mode the amounts are hidden, and the progress stays", () => {
  setPrivate(true);
  expect(envelopeCardText(row)).toEqual({
    title: "Groceries",
    details: "Spent $•••• · Budgeted $•••• of $••••",
    progress: 1,
  });
});

test("the budget counts per month, whatever its frequency", () => {
  const yearly = { ...row, categoryBudget: 1200, timeOpLength: 1, "Total Budgeted": 50 };
  expect(envelopeCardText(yearly)).toMatchObject({
    details: "Spent $288.59 · Budgeted $50.00 of $100.00",
    progress: 0.5,
  });
});

test("progress stays between 0 and 1", () => {
  expect(envelopeCardText({ ...row, "Total Budgeted": 900 }).progress).toBe(1);
  expect(envelopeCardText({ ...row, "Total Budgeted": -30 }).progress).toBe(0);
});

test("without a budget there is no progress and no 'of'", () => {
  for (const categoryBudget of [0, null, undefined])
    expect(envelopeCardText({ ...row, categoryBudget })).toEqual({
      title: "Groceries",
      details: "Spent $288.59 · Budgeted $450.00",
      progress: null,
    });
});

test("money coming in reads as received, and nothing as spent $0.00", () => {
  expect(envelopeCardText({ ...row, Activity: 20 }).details).toMatch(/^Received \$20\.00 · /);
  expect(envelopeCardText({ ...row, Activity: null, "Total Budgeted": null }).details).toBe(
    "Spent $0.00 · Budgeted $0.00 of $450.00",
  );
});

test("Available to Budget shows the month's income and what was budgeted out", () => {
  expect(
    envelopeCardText({
      categoryID: 1,
      Envelope: "Available to Budget",
      Activity: 4200,
      "Total Budgeted": -2960,
    }),
  ).toEqual({
    title: "Available to Budget",
    details: "Income $4,200.00 · Budgeted $2,960.00",
    progress: null,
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
