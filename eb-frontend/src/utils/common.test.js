import { afterEach, describe, expect, test } from "vitest";
import { DateTime } from "luxon";
import {
  buildMap,
  combineCommonObjects,
  combineObject,
  compactCurrencyFormatter,
  dataGridCurrency,
  equalRow,
  formatMoney,
  formatMoneyNoCents,
  getCurrencyColour,
  moneyAxisFormatter,
  monthlyBudget,
  removeFunctionFromArray,
} from "./common";
import { setPrivate } from "../Privacy/privacyMode";

describe("monthlyBudget", () => {
  test("turns a budget for its period into a monthly amount", () => {
    expect(monthlyBudget(1200, 1)).toBe(100); // yearly
    expect(monthlyBudget(100, 12)).toBe(100); // monthly
    expect(monthlyBudget(100, 52)).toBe(433.33); // weekly
    expect(monthlyBudget(100, 26)).toBe(216.67); // every two weeks
  });

  test("no frequency means monthly", () => {
    expect(monthlyBudget(250, null)).toBe(250);
    expect(monthlyBudget(250, undefined)).toBe(250);
  });

  test("rounds to cents", () => {
    expect(monthlyBudget(100, 1)).toBe(8.33);
    expect(monthlyBudget(100.01, 12)).toBe(100.01);
  });

  test("reads numeric strings and treats anything else as 0", () => {
    expect(monthlyBudget("1200", 1)).toBe(100);
    for (const budget of [null, undefined, "", "abc"])
      expect(monthlyBudget(budget, 12)).toBe(0);
  });
});

describe("equalRow", () => {
  test("compares the first row's fields", () => {
    expect(equalRow({ a: 1, b: "x" }, { a: 1, b: "x" })).toBe(true);
    expect(equalRow({ a: 1, b: "x" }, { a: 1, b: "y" })).toBe(false);
    expect(equalRow({ a: 1 }, { a: "1" })).toBe(false);
  });

  test("a Luxon date equals the same day as a string, whatever its time", () => {
    const date = DateTime.fromISO("2022-12-20T15:30:00");
    expect(equalRow({ date }, { date: "2022-12-20" })).toBe(true);
    expect(equalRow({ date: "2022-12-20" }, { date })).toBe(true);
    expect(equalRow({ date }, { date: DateTime.fromISO("2022-12-20") })).toBe(
      true,
    );
    expect(equalRow({ date }, { date: "2022-12-21" })).toBe(false);
  });
});

describe("compactCurrencyFormatter", () => {
  test.each([
    [0, "$0"],
    [-0, "$0"],
    [999, "$999"],
    [-400, "-$400"],
    [1000, "$1k"],
    [1500, "$1.5k"],
    [600000, "$600k"],
    [-400000, "-$400k"],
    [1200000, "$1.2M"],
    [2000000, "$2M"],
  ])("%d is %s", (value, text) => {
    expect(compactCurrencyFormatter(value)).toBe(text);
  });
});

test("dataGridCurrency formats numbers and leaves empty cells empty", () => {
  expect(dataGridCurrency(1234.5)).toBe("$1,234.50");
  expect(dataGridCurrency(-5)).toBe("-$5.00");
  expect(dataGridCurrency(0)).toBe("$0.00");
  expect(dataGridCurrency(null)).toBe(null);
  expect(dataGridCurrency(undefined)).toBe(undefined);
});

describe("formatMoney and friends", () => {
  afterEach(() => setPrivate(false));

  test("show the real amount while privacy mode is off", () => {
    expect(formatMoney(-1234.5)).toBe("-$1,234.50");
    expect(formatMoneyNoCents(1234)).toBe("$1,234");
  });

  test("show $•••• while it is on, and dataGridCurrency stays real", () => {
    setPrivate(true);
    expect(formatMoney(-1234.5)).toBe("$••••");
    expect(formatMoneyNoCents(1234.5)).toBe("$••••");
    expect(dataGridCurrency(1234.5)).toBe("$1,234.50");
  });
});

test("a chart's money axis hides when told, as a different function", () => {
  expect(moneyAxisFormatter(false)(1_200_000)).toBe("$1.2M");
  expect(moneyAxisFormatter(true)(1_200_000)).toBe("$••••");
  // MUI caches tick labels by the formatter: a new state needs a new one,
  // and the same state the same one
  expect(moneyAxisFormatter(true)).not.toBe(moneyAxisFormatter(false));
  expect(moneyAxisFormatter(true)).toBe(moneyAxisFormatter(true));
});

test("getCurrencyColour is green above zero, red below and nothing at zero", () => {
  expect(getCurrencyColour(0.01)).toBe("success.light");
  expect(getCurrencyColour(-0.01)).toBe("error.light");
  expect(getCurrencyColour(0)).toBe(undefined);
  expect(getCurrencyColour(null)).toBe(undefined);
});

test("buildMap keys the items by a field", () => {
  const a = { id: 1, name: "A" };
  const b = { id: 2, name: "B" };
  expect(buildMap([a, b], "id")).toEqual({ 1: a, 2: b });
  expect(buildMap([], "id")).toEqual({});
});

test("combineObject suffixes each field with the row's ID", () => {
  expect(combineObject({ name: "John", age: 30, id: 123 }, "id")).toEqual({
    name_123: "John",
    age_123: 30,
  });
  expect(
    combineObject({ name: "John", dept: "HR", id: 1 }, "id", ["dept"], {
      kept: true,
    }),
  ).toEqual({ kept: true, name_1: "John" });
});

test("combineCommonObjects merges neighbouring rows with the same key", () => {
  const rows = [
    { id: 1, name: "John", department: "HR" },
    { id: 2, name: "Jane", department: "HR" },
    { id: 3, name: "Anthony", department: "IT" },
  ];
  expect(combineCommonObjects(rows, "department", "id")).toEqual([
    { name_1: "John", name_2: "Jane", department: "HR" },
    { name_3: "Anthony", department: "IT" },
  ]);
});

test("removeFunctionFromArray removes that function only", () => {
  const a = () => {};
  const b = () => {};
  expect(removeFunctionFromArray([a, b, a], a)).toEqual([b]);
  expect(removeFunctionFromArray([b], a)).toEqual([b]);
});
