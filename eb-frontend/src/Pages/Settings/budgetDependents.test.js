import { describe, expect, test } from "vitest";
import { staleBudgets } from "./budgetDependents";

const options = {
  field: "categoryBudgetFormula",
  getRowId: (row) => row.categoryID,
};
const formula = (categoryID, categoryBudget, categoryBudgetFormula = "=1") => ({
  categoryID,
  categoryBudget,
  categoryBudgetFormula,
});
const value = (number) => ({ type: "value", value: number });
const lookup = (results) =>
  Object.fromEntries(
    Object.entries(results).map(([id, result]) => [
      id,
      { categoryBudgetFormula: result },
    ]),
  );

describe("staleBudgets", () => {
  test("lists the formula rows whose result differs from the stored budget, in cents", () => {
    const rows = [formula(3, 120), formula(4, 14.68), formula(5, 10)];
    const results = lookup({ 3: value(130), 4: value(14.6787), 5: value(10) });
    expect(staleBudgets(rows, results, options)).toEqual([
      { row: rows[0], value: 130 },
    ]);
  });

  test("leaves out plain numbers, headings, unsaved rows, errors and results that aren't numbers", () => {
    const rows = [
      formula(1, 5, null),
      { header: true, gridRowID: "g1", categoryBudgetFormula: "=1" },
      { ...formula(2, 5), newRow: true },
      formula(3, 5),
      formula(4, 5),
      formula(5, 5),
    ];
    const results = lookup({
      1: value(9),
      2: value(9),
      3: { type: "error", code: "#REF!", message: "gone" },
      4: value("abc"),
      5: value(null),
    });
    expect(staleBudgets(rows, results, options)).toEqual([]);
  });

  test("a row with no result yet is left alone", () => {
    expect(staleBudgets([formula(3, 5)], {}, options)).toEqual([]);
  });
});
