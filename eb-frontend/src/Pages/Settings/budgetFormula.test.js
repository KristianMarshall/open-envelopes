import { describe, expect, test } from "vitest";
import {
  budgetFromFormulaResult,
  isFormula,
  roundCents,
} from "./budgetFormula";

describe("isFormula", () => {
  test("is text that starts with =", () => {
    expect(isFormula("=12.99*1.13")).toBe(true);
    expect(isFormula("12.99")).toBe(false);
    expect(isFormula(12.99)).toBe(false);
    expect(isFormula(null)).toBe(false);
    expect(isFormula(undefined)).toBe(false);
  });
});

describe("roundCents", () => {
  test("rounds to two decimals like the DECIMAL(8, 2) column", () => {
    expect(roundCents(14.6787)).toBe(14.68);
    expect(roundCents(541.6667)).toBe(541.67);
    expect(roundCents(120)).toBe(120);
  });
});

describe("budgetFromFormulaResult", () => {
  test("a number result is rounded to cents", () => {
    expect(budgetFromFormulaResult({ type: "value", value: 14.6787 })).toBe(
      14.68,
    );
  });

  test("an error result is refused with its code and message", () => {
    expect(() =>
      budgetFromFormulaResult({
        type: "error",
        code: "#DIV/0!",
        message: "Division by zero.",
      }),
    ).toThrow("Formula error #DIV/0!: Division by zero.");
  });

  test("a result that isn't a finite number is refused", () => {
    expect(() =>
      budgetFromFormulaResult({ type: "value", value: "abc" }),
    ).toThrow(/work out to a number/);
    expect(() =>
      budgetFromFormulaResult({ type: "value", value: null }),
    ).toThrow();
    expect(() =>
      budgetFromFormulaResult({ type: "value", value: Infinity }),
    ).toThrow();
    expect(() => budgetFromFormulaResult(null)).toThrow();
  });
});
