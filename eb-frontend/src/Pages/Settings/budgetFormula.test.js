import { describe, expect, test } from "vitest";
import {
  budgetFromField,
  budgetFromFormulaResult,
  formatBudget,
  formulaProblem,
  isFormula,
  parseBudgetText,
  payFunctions,
  roundCents,
  unsupportedFormulaPart,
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

describe("unsupportedFormulaPart", () => {
  test("refuses what is stored by view position", () => {
    expect(
      unsupportedFormulaPart(
        "=SUM(RANGE_REF(COLUMN_FROM(2), ROW_FROM(2), COLUMN_TO(2), ROW_TO(3)))",
      ),
    ).toMatch(/Ranges/);
    expect(
      unsupportedFormulaPart('=SUM(COLUMN_VALUES("monthlyBudget"))'),
    ).toMatch(/Ranges/);
  });

  test("accepts a reference to one cell, numbers and the pay functions", () => {
    expect(
      unsupportedFormulaPart(
        '=REF(COLUMN("categoryBudgetFormula"), ROW(3)) / 10 + INCOME()',
      ),
    ).toBeUndefined();
    expect(unsupportedFormulaPart("=12.99*1.13")).toBeUndefined();
  });
});

describe("payFunctions", () => {
  test("PAYCHECK and INCOME take no arguments and give the saved pay", () => {
    const functions = payFunctions({ paycheque: 2100, monthlyIncome: 4550 });
    expect(Object.keys(functions)).toEqual(["PAYCHECK", "INCOME"]);
    expect(functions.PAYCHECK.apply([], {})).toBe(2100);
    expect(functions.INCOME.apply([], {})).toBe(4550);
    expect(functions.INCOME).toMatchObject({ minArgs: 0, maxArgs: 0 });
  });
});

describe("formulaProblem", () => {
  test("a lone = and text that isn't a formula are refused", () => {
    expect(formulaProblem("=")).toMatch(/after the =/);
    expect(formulaProblem("=  ")).toMatch(/after the =/);
    expect(formulaProblem("'=5")).toMatch(/starts with =/);
    expect(formulaProblem("")).toMatch(/starts with =/);
  });

  test("ranges are refused and other formulas pass", () => {
    expect(
      formulaProblem('=SUM(COLUMN_VALUES("monthlyBudget"))'),
    ).toMatch(/Ranges/);
    expect(formulaProblem("=12.99*1.13")).toBeUndefined();
  });
});

describe("parseBudgetText", () => {
  test("a number, with or without a dollar sign and commas, in cents", () => {
    expect(parseBudgetText("1200")).toBe(1200);
    expect(parseBudgetText(" $1,200.50 ")).toBe(1200.5);
    expect(parseBudgetText("-5")).toBe(-5);
    expect(parseBudgetText("0")).toBe(0);
    expect(parseBudgetText("12.345")).toBe(12.35);
    expect(parseBudgetText(80)).toBe(80);
  });

  test("an empty or invalid value is null, never NaN", () => {
    expect(parseBudgetText("")).toBeNull();
    expect(parseBudgetText("   ")).toBeNull();
    expect(parseBudgetText("NaN")).toBeNull();
    expect(parseBudgetText("Na")).toBeNull();
    expect(parseBudgetText("12abc")).toBeNull();
    expect(parseBudgetText("Infinity")).toBeNull();
    expect(parseBudgetText(null)).toBeNull();
    expect(parseBudgetText(undefined)).toBeNull();
  });
});

describe("formatBudget", () => {
  test("numbers are currency", () => {
    expect(formatBudget(1200)).toBe("$1,200.00");
    expect(formatBudget(0)).toBe("$0.00");
    expect(formatBudget(-5)).toBe("-$5.00");
  });

  test("text stays text and anything else shows nothing, never $NaN", () => {
    expect(formatBudget("Rent")).toBe("Rent");
    expect(formatBudget(NaN)).toBe("");
    expect(formatBudget(null)).toBe("");
    expect(formatBudget(undefined)).toBe("");
    expect(formatBudget(true)).toBe("");
  });
});

describe("budgetFromField", () => {
  const stored = '=REF(COLUMN("categoryBudgetFormula"), ROW(3)) / 10';

  test("the stored formula, unchanged, sets nothing", () => {
    expect(budgetFromField(stored, stored)).toEqual({});
    expect(budgetFromField(` ${stored} `, stored)).toEqual({});
  });

  test("a typed formula is passed on to be worked out", () => {
    expect(budgetFromField("=INCOME()/50", stored)).toEqual({
      categoryBudgetFormula: "=INCOME()/50",
    });
    expect(budgetFromField("=12*2", undefined)).toEqual({
      categoryBudgetFormula: "=12*2",
    });
    // A lone = too: the page refuses it with a message
    expect(budgetFromField("=", undefined)).toEqual({
      categoryBudgetFormula: "=",
    });
  });

  test("a number replaces a formula; empty is 0", () => {
    expect(budgetFromField("$1,200", stored)).toEqual({
      categoryBudget: 1200,
      categoryBudgetFormula: null,
    });
    expect(budgetFromField("", undefined)).toEqual({
      categoryBudget: 0,
      categoryBudgetFormula: null,
    });
  });

  test("text that is neither is null", () => {
    expect(budgetFromField("abc", undefined)).toBeNull();
  });
});
