import { expect, test } from "vitest";
import {
  allocationSlices,
  holdingRowsOf,
  incompleteReasons,
  onlyTabChanged,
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
});

test("allocation is unavailable while a holding has no value", () => {
  const rows = holdingRowsOf(accounts, [{ ...holdings[0], value: null }]);
  expect(allocationSlices(rows)).toBeNull();
});

test("spanChange: the total's change between the span's first and last points", () => {
  const twoAccounts = [{ portfolioAccountID: 1 }, { portfolioAccountID: 2 }];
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

test("only a change of the tab parameter counts as a tab change", () => {
  const url = (search) => new URL(`http://app/portfolio${search}`);
  expect(onlyTabChanged(url(""), url("?tab=activity"))).toBe(true);
  expect(onlyTabChanged(url("?account=2"), url("?account=2&tab=activity"))).toBe(true);
  expect(onlyTabChanged(url("?tab=activity"), url("?account=2&tab=activity"))).toBe(false);
  // A revalidation of the same URL is not a tab change
  expect(onlyTabChanged(url("?tab=activity"), url("?tab=activity"))).toBe(false);
});
