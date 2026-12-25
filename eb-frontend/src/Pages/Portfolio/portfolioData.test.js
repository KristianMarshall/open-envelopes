import { expect, test } from "vitest";
import {
  allocationSlices,
  holdingRowsOf,
  holdingSearch,
  holdingSeries,
  holdingSummary,
  incompleteReasons,
  onlyViewChanged,
  rangeGain,
  spanChange,
  splitHintText,
  splitRowOf,
  sumOrNull,
  totalRowOf,
} from "./portfolioData";

test("a split's missing amount doesn't make the figures incomplete", () => {
  const split = { activityDate: "2022-12-01", activityType: "split", activityAmount: null };
  expect(incompleteReasons([{ value: 1 }], [split], "2022-12-20")).toEqual([]);
  const old = { activityDate: "2022-12-01", activityType: "buy", activityAmount: null };
  expect(incompleteReasons([{ value: null }], [old], "2022-12-20")).toEqual([
    "a saved price or exchange rate is missing",
    "some activities have no CAD amount",
  ]);
  expect(incompleteReasons([], [old], "2022-11-30"), "not yet").toEqual([]);
});

const hint = {
  portfolioAccountID: 1,
  securityID: 4,
  symbol: "AAPL",
  splitDate: "2020-08-31",
  splitNew: 4,
  splitOld: 1,
};

test("a split hint says what Yahoo lists and which account has no Split", () => {
  expect(splitHintText(hint, "TFSA")).toBe(
    "Yahoo lists a 4-for-1 split of AAPL on Aug 31, 2020, and TFSA has no Split for it. Its value is off from that date until you add it.",
  );
});

test("a split hint's Add split fills in the Split", () => {
  expect(splitRowOf(hint)).toEqual({
    portfolioAccountID: 1,
    activityDate: "2020-08-31",
    activityType: "split",
    securityID: 4,
    activitySplitNew: 4,
    activitySplitOld: 1,
  });
});

const accounts = [
  { portfolioAccountID: 1, cash: 100.1, pendingCash: 0.2 },
  { portfolioAccountID: 2, cash: 0, pendingCash: 0 },
];
const holdings = [
  {
    portfolioAccountID: 1,
    securityID: 1,
    symbol: "A",
    value: 50,
    gain: 5,
    today: 1,
  },
  {
    portfolioAccountID: 1,
    securityID: 2,
    symbol: "B",
    value: 200,
    gain: -10,
    today: null,
  },
];

test("a sum over a null is null, not a smaller number", () => {
  expect(sumOrNull([{ x: 0.1 }, { x: 0.2 }], "x")).toBe(0.3);
  expect(sumOrNull([{ x: 1 }, { x: null }], "x")).toBeNull();
  expect(sumOrNull([], "x")).toBe(0);
});

test("holding rows are largest first, then a cash row that includes pending cash", () => {
  const rows = holdingRowsOf(accounts, holdings);
  expect(rows.map((row) => row.symbol)).toEqual(["B", "A", "Cash"]);
  const cash = rows.at(-1);
  expect(cash).toMatchObject({ isCash: true, value: 100.3, pendingCash: 0.2 });
  expect(rows[1].dayChangePct).toBeCloseTo(1 / 49);
  expect(rows[0].dayChangePct).toBeNull();
});

test("the total row adds the values, and the gain of the holdings only", () => {
  const rows = holdingRowsOf(accounts, holdings);
  expect(totalRowOf(rows)).toMatchObject({ value: 350.3, gain: -5 });
});

test("the total row has no value while a holding has none", () => {
  const rows = holdingRowsOf(accounts, [{ ...holdings[0], value: null }]);
  expect(totalRowOf(rows).value).toBeNull();
});

test("allocation has a slice per symbol and one for cash", () => {
  const slices = allocationSlices(holdingRowsOf(accounts, holdings));
  expect(slices.map((slice) => slice.id)).toEqual(["B", "A", "cash"]);
  expect(slices[0].securityID).toBe(holdings.find((row) => row.symbol === "B").securityID);
});

test("allocation is unavailable while a holding has no value", () => {
  const rows = holdingRowsOf(accounts, [{ ...holdings[0], value: null }]);
  expect(allocationSlices(rows)).toBeNull();
});

test("spanChange: the total's change between the span's first and last points", () => {
  const twoAccounts = ["account1", "account2"];
  const history = [
    { date: "2022-10-01", account1: 100, account2: 0 },
    { date: "2022-10-02", account1: 110, account2: 5.1 },
    { date: "2022-10-03", account1: 120, account2: 30.2 },
    { date: "2022-10-04", account1: null, account2: 30 },
  ];
  // Dragged right to left: the same span
  const span = spanChange(history, twoAccounts, "2022-10-03", "2022-09-30");
  expect(span).toMatchObject({
    from: "2022-10-01",
    to: "2022-10-03",
    start: 100,
    end: 150.2,
    change: 50.2,
  });
  expect(span.percent).toBeCloseTo(0.502);
  // One point is no span; an unknown value is no change
  expect(
    spanChange(history, twoAccounts, "2022-10-02", "2022-10-02"),
  ).toBeNull();
  expect(
    spanChange(history, twoAccounts, "2022-10-02", "2022-10-04"),
  ).toBeNull();
});

test("only a change of the tab or holding parameter counts as a view change", () => {
  const url = (search) => new URL(`http://app/portfolio${search}`);
  expect(onlyViewChanged(url(""), url("?tab=activity"))).toBe(true);
  expect(onlyViewChanged(url("?account=2"), url("?account=2&tab=activity"))).toBe(true);
  expect(onlyViewChanged(url("?account=2"), url("?account=2&holding=5"))).toBe(true);
  expect(onlyViewChanged(url("?tab=activity"), url("?account=2&tab=activity"))).toBe(false);
  // A revalidation of the same URL is not a view change
  expect(onlyViewChanged(url("?tab=activity"), url("?tab=activity"))).toBe(false);
});

test("a holding's view keeps the account and leaves the tab", () => {
  const params = new URLSearchParams("account=2&tab=activity");
  expect(holdingSearch(params, 5)).toBe("?account=2&holding=5");
  expect(holdingSearch(new URLSearchParams("holding=5&account=2"), null)).toBe("?account=2");
});

const xeqt = (fields) => ({
  securityID: 5,
  symbol: "XEQT.TO",
  name: "iShares Core Equity",
  currency: "CAD",
  realized: 0,
  dividends: 0,
  ...fields,
});

test("a holding in two accounts is added up", () => {
  const summary = holdingSummary(
    [
      xeqt({ portfolioAccountID: 1, shares: 10, value: 300, cost: 250, avgCost: 25, price: 30, today: 2, realized: 5, dividends: 1.5, since: "2022-09-01" }),
      xeqt({ portfolioAccountID: 2, shares: 30, value: 900, cost: 870, avgCost: 29, price: 30, today: 6, since: "2022-08-30" }),
    ],
    [],
  );
  expect(summary).toMatchObject({
    symbol: "XEQT.TO",
    isSold: false,
    shares: 40,
    value: 1200,
    cost: 1120,
    gain: 80,
    today: 8,
    avgCost: 28, // (25 x 10 + 29 x 30) / 40
    price: 30,
    realized: 5,
    dividends: 1.5,
    totalReturn: 86.5,
    since: "2022-08-30",
  });
  expect(summary.gainPct).toBeCloseTo(80 / 1120);
  expect(summary.todayPct).toBeCloseTo(8 / 1192);
});

test("a sold holding has its realized gain and dividends, and an unknown value is null", () => {
  const sold = holdingSummary([], [xeqt({ realized: -20, dividends: 3, soldOn: "2022-11-01" }), xeqt({ realized: 10, soldOn: "2022-12-01" })]);
  expect(sold).toMatchObject({ isSold: true, shares: 0, totalReturn: -7, soldOn: "2022-12-01", avgCost: null });
  const unpriced = holdingSummary([xeqt({ shares: 1, value: null, cost: 10, avgCost: 10, today: null })], []);
  expect(unpriced).toMatchObject({ value: null, gain: null, totalReturn: null });
  expect(holdingSummary([], [])).toBeNull();
});

test("the chart by holding: the largest first, the rest as Other, then cash", () => {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8].map((securityID) => ({
    securityID,
    symbol: `S${securityID}`,
    value: securityID * 10,
  }));
  const history = [
    { date: "2022-12-19", cash: 5, value8: 70, value7: 60, value1: null, value9: 4 },
    { date: "2022-12-20", cash: 5, value8: 80, value7: 70, value2: 20, value1: 10 },
  ];
  const { series, rows: points } = holdingSeries(history, [...rows, { isCash: true, value: 5 }]);
  expect(series.map((item) => item.key)).toEqual([
    "value8", "value7", "value6", "value5", "value4", "value3", "other", "cash",
  ]);
  expect(series[0]).toMatchObject({ label: "S8", securityID: 8, rank: 0 });
  expect(series.at(-2)).toMatchObject({ label: "Other", rank: null });
  // Not held is 0; the sold S9 is in Other, and S1's unknown value makes it unknown
  expect(points[0]).toMatchObject({ value6: 0, other: null, cash: 5 });
  expect(points[1]).toMatchObject({ value8: 80, other: 30 });
  // Seven holdings fit without an Other
  expect(holdingSeries([], rows.slice(0, 7)).series.map((item) => item.key)).toContain("value1");
});

test("the gain over a range leaves out money put in and taken out", () => {
  const history = [
    { date: "2022-12-01", account1: 1000, account2: 500 },
    { date: "2022-12-02", account1: 1300, account2: 510 },
    { date: "2022-12-03", account1: 1320, account2: 440 },
  ];
  const flow = (activityDate, activityType, activityAmount) => ({ activityDate, activityType, activityAmount });
  const activities = [
    flow("2022-11-20", "deposit", 1400),
    flow("2022-12-01", "deposit", 90),
    flow("2022-12-02", "deposit", 250),
    flow("2022-12-02", "buy", -200),
    flow("2022-12-02", "dividend", 5),
    flow("2022-12-03", "withdrawal", -80),
    flow("2022-12-09", "deposit", 1000),
  ];
  const keys = ["account1", "account2"];
  // 1500 to 1760 with 170 put in since the first day's end
  expect(rangeGain(history, keys, activities)).toEqual({ gain: 90, added: 170, dividends: 5, isWhole: false });
  // From the first activity on, everything put in counts: 1760 - 260
  expect(rangeGain(history, keys, activities.slice(1))).toEqual({ gain: 1500, added: 260, dividends: 5, isWhole: true });
  expect(rangeGain([], keys, activities)).toBeNull();
  expect(rangeGain([{ date: "2022-12-01", account1: null, account2: 1 }], keys, activities)).toBeNull();
});
