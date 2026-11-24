// The assistant's Portfolio tools, with the query functions replaced, so no
// database is needed: what a reply leaves out, a null staying null, budget
// rows marked as such, and the arguments each tool takes.
const { test, mock, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../Assistant/tools");
const portfolio = require("../db/queries/Portfolio.queries");
const netWorthLink = require("../db/queries/PortfolioNetWorth.queries");

const byName = (name) => tools.find((tool) => tool.name === name);
const ctx = { today: "2026-11-23", sourceID: "assistant:tab" };

const accounts = [
  { portfolioAccountID: 1, portfolioAccountName: "TFSA", value: 100.1 },
  { portfolioAccountID: 2, portfolioAccountName: "RRSP", value: null },
];
const snapshot = {
  date: "2026-11-23",
  pricesAt: "2026-11-20",
  accounts,
  securities: [{ securityID: 1 }],
  activities: [{ activityID: 1 }],
  holdings: [
    { portfolioAccountID: 1, symbol: "XEQT.TO", value: 50 },
    { portfolioAccountID: 2, symbol: "AAPL", value: null },
  ],
  history: [
    { date: "2026-10-30", account1: 90.1, account2: 10 },
    { date: "2026-10-31", account1: 90.2, account2: 10.1 },
    { date: "2026-11-01", account1: 91, account2: null },
    { date: "2026-11-23", account1: 100.1, account2: null },
  ],
};

afterEach(() => mock.restoreAll());

test("get_portfolio leaves out the activity list and history, and keeps a null", async () => {
  mock.method(portfolio, "snapshot", async () => snapshot);
  const result = await byName("get_portfolio").run({}, ctx);
  assert.deepEqual(Object.keys(result).sort(), [
    "accounts",
    "date",
    "holdings",
    "pricesAt",
  ]);
  assert.equal(portfolio.snapshot.mock.calls[0].arguments[0], ctx.today);
  assert.equal(result.accounts[1].value, null);
  assert.equal(result.holdings[1].value, null);
});

test("get_portfolio narrows to one account and refuses an unknown one", async () => {
  mock.method(portfolio, "snapshot", async () => snapshot);
  const tool = byName("get_portfolio");
  const one = await tool.run({ portfolioAccountID: 1 }, ctx);
  assert.deepEqual(one.accounts.map((row) => row.portfolioAccountName), ["TFSA"]);
  assert.deepEqual(one.holdings.map((row) => row.symbol), ["XEQT.TO"]);
  await assert.rejects(tool.run({ portfolioAccountID: 9 }, ctx), /not found/);
});

test("list_portfolio_activity filters, sorts newest first and marks budget rows", async () => {
  mock.method(portfolio, "readAccounts", async () => accounts);
  mock.method(portfolio, "readActivities", async () => [
    { activityID: null, transactionID: 40, portfolioAccountID: 1, activityDate: "2026-01-01", activityType: "deposit", activityAmount: 500 },
    { activityID: 5, portfolioAccountID: 1, activityDate: "2026-02-01", activityType: "buy", securityID: 1, securitySymbol: "XEQT.TO", activityAmount: -100 },
    { activityID: 6, portfolioAccountID: 7, activityDate: "2026-03-01", activityType: "buy", securityID: 1, activityAmount: -5 },
  ]);
  const tool = byName("list_portfolio_activity");

  const all = await tool.run({}, ctx);
  // The row of a deleted account (7) is left out
  assert.equal(all.matched, 2);
  assert.equal(all.rows[0].activityID, 5);
  assert.equal(all.rows[0].account, "TFSA");
  assert.equal(all.rows[0].symbol, "XEQT.TO");
  assert.equal(all.rows[0].fromBudget, undefined);
  assert.equal(all.rows[1].activityID, null);
  assert.equal(all.rows[1].fromBudget, true);
  assert.equal(all.rows[1].transactionID, 40);

  const limited = await tool.run({ limit: 1 }, ctx);
  assert.equal(limited.rows.length, 1);
  assert.equal(limited.matched, 2);
  assert.equal((await tool.run({ type: "deposit" }, ctx)).matched, 1);
  assert.equal((await tool.run({ securityID: 1 }, ctx)).matched, 1);
  assert.equal((await tool.run({ from: "2026-02-01" }, ctx)).matched, 1);
  assert.equal((await tool.run({ to: "2026-01-31" }, ctx)).matched, 1);
  await assert.rejects(tool.run({ portfolioAccountID: 9 }, ctx), /not found/);
});

test("portfolio_value_history gives month ends, and an unknown value makes the total null", async () => {
  mock.method(portfolio, "snapshot", async () => snapshot);
  const tool = byName("portfolio_value_history");

  const months = await tool.run({}, ctx);
  assert.deepEqual(
    months.points.map((point) => point.date),
    ["2026-10-31", "2026-11-23"]
  );
  assert.equal(months.points[0].total, 100.3);
  assert.deepEqual(months.points[0].values, { TFSA: 90.2, RRSP: 10.1 });
  assert.equal(months.points[1].total, null);
  assert.equal(months.points[1].values.RRSP, null);

  const days = await tool.run({ interval: "day", from: "2026-11-01" }, ctx);
  assert.equal(days.points.length, 2);

  const one = await tool.run({ portfolioAccountID: 1 }, ctx);
  assert.equal(one.points[1].total, 100.1);
  assert.deepEqual(Object.keys(one.points[1].values), ["TFSA"]);
});

test("portfolio_value_history refuses too many days", async () => {
  const history = Array.from({ length: 401 }, (_, day) => ({
    date: `D${day}`,
    account1: 1,
    account2: 1,
  }));
  mock.method(portfolio, "snapshot", async () => ({ ...snapshot, history }));
  await assert.rejects(
    byName("portfolio_value_history").run({ interval: "day" }, ctx),
    /Narrow the dates/
  );
});

test("preview_net_worth_link checks today before it reads anything", async () => {
  const preview = mock.method(netWorthLink, "previewLink", async () => ({ token: "t", entries: [] }));
  const tool = byName("preview_net_worth_link");
  await assert.rejects(
    tool.run({ portfolioAccountID: 1, netWorthCatID: 2 }, { today: "2001-01-01" }),
    /today's local date/
  );
  assert.equal(preview.mock.callCount(), 0);
});
