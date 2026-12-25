import { expect, test } from "vitest";
import recording from "./portfolio.json";
import { samplePortfolio, samplePriceHistory } from "./portfolio";

const TODAY = "2022-12-20";

test("the recording's last day becomes today", () => {
  const { snapshot, holdingHistory } = samplePortfolio(TODAY);
  expect(snapshot.date).toBe(TODAY);
  expect(snapshot.history.at(-1).date).toBe(TODAY);
  expect(holdingHistory.at(-1).date).toBe(TODAY);
});

test("every date moves by the same number of days, and nothing else changes", () => {
  const { snapshot } = samplePortfolio(TODAY);
  const first = recording.snapshot.activities[0];
  const moved = snapshot.activities[0];
  const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
  expect(days(first.activityDate, moved.activityDate)).toBe(days(recording.recordedOn, TODAY));
  expect(snapshot.securities[0].securityPricesFetched.slice(10)).toBe(
    recording.snapshot.securities[0].securityPricesFetched.slice(10),
  );
  expect(snapshot.accounts).toEqual(recording.snapshot.accounts);
  const withoutSince = (rows) => rows.map((row) => ({ ...row, since: null }));
  expect(withoutSince(snapshot.holdings)).toEqual(withoutSince(recording.snapshot.holdings));
});

test("each account has its own value history, and the last day of each is today", () => {
  const { accounts, accountHistories } = samplePortfolio(TODAY);
  expect(accounts.length).toBe(3);
  for (const { portfolioAccountID } of accounts) expect(accountHistories[portfolioAccountID].at(-1).date).toBe(TODAY);
});

test("each holding has prices for every range, ending at the price it shows", () => {
  const portfolio = samplePortfolio(TODAY);
  for (const { securityID, price } of portfolio.snapshot.holdings)
    for (const range of ["1D", "1W", "1M", "YTD", "5Y"]) {
      const { base, points } = samplePriceHistory(portfolio, securityID, range);
      expect(base.close).toBeGreaterThan(0);
      expect(points.length).toBeGreaterThan(10);
      expect(points.at(-1).close).toBeCloseTo(price, 1);
      expect("at" in points[0]).toBe(range === "1D" || range === "1W");
    }
});
