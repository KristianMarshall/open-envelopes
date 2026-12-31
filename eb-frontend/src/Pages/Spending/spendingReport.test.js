import { expect, test } from "vitest";
import {
  monthlySeries,
  monthsInRange,
  rangeInWords,
  spendingLines,
  spendingReport,
  spendingSlices,
  sumOfLast,
} from "./spendingReport";

const envelope = (categoryID, categoryName, catGroupID, more) => ({
  categoryID,
  categoryName,
  catGroupID,
  categoryHidden: 0,
  categoryDeleted: 0,
  categoryBudget: 0,
  timeOpID: 2,
  ...more,
});
const report = (rows) =>
  spendingReport({
    rows,
    endDate: "2022-12-20",
    categories: [
      envelope(1, "Available to Budget", 1, { categoryBudget: 2000 }),
      envelope(2, "Account Transfer", 1),
      envelope(3, "Food", 3, { categoryBudget: 100 }),
      envelope(4, "Fun", 3),
      envelope(5, "Insurance", 4, { categoryBudget: 1200, timeOpID: 1 }),
      envelope(6, "Old hobby", 4, { categoryBudget: 50, categoryDeleted: 1 }),
      envelope(7, "Never used", 5),
    ],
    categoryGroups: [
      { catGroupID: 1, catGroupName: "Built-in" },
      { catGroupID: 3, catGroupName: "Everyday" },
      { catGroupID: 4, catGroupName: "Yearly" },
      { catGroupID: 5, catGroupName: "Empty" },
    ],
    timeOptions: [
      { timeOpID: 1, timeOpLength: 1 },
      { timeOpID: 2, timeOpLength: 12 },
    ],
    vendors: [
      { vendorID: 7, vendorName: "Costco" },
      { vendorID: 8, vendorName: "Corner shop" },
    ],
  });
const rows = [
  { categoryID: 1, vendorID: null, date: "2022-12", amount: 2000 },
  { categoryID: 3, vendorID: 7, date: "2022-11", amount: -80.1 },
  { categoryID: 3, vendorID: 7, date: "2022-12", amount: -10.1 },
  { categoryID: 3, vendorID: 8, date: "2022-12", amount: -20 },
  { categoryID: 3, vendorID: null, date: "2022-12", amount: -0.1 },
  { categoryID: 4, vendorID: 8, date: "2022-12", amount: 12 },
  { categoryID: 6, vendorID: null, date: "2022-01", amount: -500 },
];

test("adds up each envelope and group by month, the most spent first", () => {
  const { months, income, spent, groups } = report(rows);
  expect(months).toHaveLength(12);
  expect([months[0], months[11]]).toEqual(["2022-01", "2022-12"]);
  expect(income[11]).toBe(2000);
  expect(spent[0]).toBe(500);
  expect(spent[10]).toBe(80.1);
  expect(spent[11]).toBe(18.2); // 30.20 less the 12.00 refund
  // Built-in and a group with nothing to show are left out
  expect(groups.map((group) => group.name)).toEqual(["Yearly", "Everyday"]);
  expect(groups[1].envelopes.map((one) => one.name)).toEqual(["Food", "Fun"]);
});

test("an envelope's vendors, the most spent first", () => {
  const [food, fun] = report(rows).groups[1].envelopes;
  expect(food.vendors.map((one) => [one.vendorID, one.name, sumOfLast(one.spent, 12)])).toEqual([
    [7, "Costco", 90.2],
    [8, "Corner shop", 20],
    [0, "No vendor", 0.1],
  ]);
  expect(fun.vendors.map((one) => one.name)).toEqual(["Corner shop"]);
});

test("a budget is a month's, and a deleted envelope has none", () => {
  const [yearly, everyday] = report(rows).groups;
  expect(everyday.budget).toBe(100);
  expect(yearly.budget).toBe(100); // 1,200 a year
  expect(yearly.envelopes.find((one) => one.name === "Old hobby").budget).toBe(0);
});

test("the ranges end with the chosen month", () => {
  expect(monthsInRange("3M", "2022-12-20")).toBe(3);
  expect(monthsInRange("YTD", "2022-05")).toBe(5);
  expect(sumOfLast([1, 2.1, 3.2], 2)).toBe(5.3);
  expect(rangeInWords(1, "2022-12-20")).toBe("in December 2022");
  expect(rangeInWords(3, "2022-12")).toBe("from October to December 2022");
  expect(rangeInWords(3, "2023-01")).toBe("from November 2022 to January 2023");
});

test("the lines are for the range, and keep their colour when it changes", () => {
  const { groups } = report(rows);
  const lines = (months) =>
    spendingLines(groups, months, ["blue", "red"], "grey").map(
      ({ name, colour, total, budget, share }) => [name, colour, total, budget, share],
    );
  expect(lines(1)).toEqual([
    ["Everyday", "red", 18.2, 100, 1],
    ["Yearly", "blue", 0, 100, 0],
  ]);
  expect(lines(12)[0].slice(0, 4)).toEqual(["Yearly", "blue", 500, 1200]);
});

test("a slice for what was spent, with the colourless ones as one", () => {
  const food = report(rows).groups[1].envelopes;
  // Fun got more back than it cost: a line, but no slice
  const lines = spendingLines(food, 1, ["blue"], "grey");
  expect(lines.map((line) => line.total)).toEqual([30.2, -12]);
  expect(spendingSlices(lines, "grey").map((slice) => slice.label)).toEqual(["Food"]);

  const everything = spendingLines(report(rows).groups, 12, ["blue"], "grey");
  expect(spendingSlices(everything, "grey")).toEqual([
    expect.objectContaining({ label: "Yearly", value: 500, color: "blue" }),
    { id: "other", label: "Everything else", value: 98.3, color: "grey" },
  ]);
});

test("a bar's parts have the donut's colours, with the colourless ones as one", () => {
  const { groups } = report(rows);
  const parts = monthlySeries(groups, ["blue"], "grey");
  expect(parts.map(({ label, color }) => [label, color])).toEqual([
    ["Yearly", "blue"],
    ["Everything else", "grey"],
  ]);
  expect(parts[1].data).toEqual(groups[1].spent);
  // Nothing spent all year
  const unspent = { name: "Vacation", spent: Array(12).fill(0) };
  expect(monthlySeries([unspent], ["blue"], "grey")).toEqual([]);
});
