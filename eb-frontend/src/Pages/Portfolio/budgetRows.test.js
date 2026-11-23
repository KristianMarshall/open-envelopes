import { expect, test } from "vitest";
import { budgetRowUpdates, isBudgetRow } from "./budgetRows";

const budget = (id, amount) => ({
  activityID: null,
  gridRowID: `budget-${id}`,
  transactionID: id,
  activityAmount: amount,
});
const typed = { activityID: 5, gridRowID: 5, activityAmount: -10 };
const newRow = { activityID: -1, gridRowID: -1, newRow: true };

test("a budget row has no activity ID", () => {
  expect(isBudgetRow(budget(1, 5))).toBe(true);
  expect(isBudgetRow(typed)).toBe(false);
  expect(isBudgetRow(newRow)).toBe(false);
});

test("nothing changes when the rows match", () => {
  expect(budgetRowUpdates([budget(1, 5), typed], [budget(1, 5), typed])).toEqual([]);
});

test("added, changed and removed budget rows", () => {
  const updates = budgetRowUpdates(
    [budget(1, 5), budget(2, 7)],
    [budget(1, 6), budget(3, 9)],
  );
  expect(updates).toEqual([
    budget(1, 6),
    budget(3, 9),
    { gridRowID: "budget-2", _action: "delete" },
  ]);
});

test("typed rows and rows being added are never touched", () => {
  const updates = budgetRowUpdates([typed, newRow], [budget(1, 5)]);
  expect(updates).toEqual([budget(1, 5)]);
});
