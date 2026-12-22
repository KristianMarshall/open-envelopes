import { expect, test } from "vitest";
import recording from "./portfolio.json";
import { samplePortfolio } from "./portfolio";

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
