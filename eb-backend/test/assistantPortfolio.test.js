// The assistant's Portfolio tools, with the query functions replaced, so no
// database is needed: what a reply leaves out, a null staying null, budget
// rows marked as such, and the arguments each tool takes.
const { test, mock, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { DateTime } = require("luxon");
const tools = require("../Assistant/tools");
const portfolio = require("../db/queries/Portfolio.queries");
const netWorthLink = require("../db/queries/PortfolioNetWorth.queries");

const byName = (name) => tools.find((tool) => tool.name === name);
// A change tool needs today to be within a day of the real date
const ctx = { today: DateTime.now().toISODate(), sourceID: "assistant:tab" };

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
  splitHints: [
    { portfolioAccountID: 2, securityID: 2, symbol: "AAPL", splitDate: "2026-11-02", splitNew: 4, splitOld: 1 },
  ],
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
    "splitHints",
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
  assert.deepEqual(one.splitHints, [], "the hint is the RRSP's");
  const rrsp = await tool.run({ portfolioAccountID: 2 }, ctx);
  assert.equal(rrsp.splitHints[0].symbol, "AAPL");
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

const trade = {
  portfolioAccountID: 1,
  date: "2022-12-19",
  type: "buy",
  securityID: 1,
  shares: 2.5,
  price: 25,
};

test("create_portfolio_activities takes 1 to 100 rows, each checked", () => {
  const input = byName("create_portfolio_activities").input;
  const ok = (activities) => input.safeParse({ summary: "s", activities }).success;
  assert.equal(ok([trade]), true);
  assert.equal(ok(Array(100).fill(trade)), true);
  assert.equal(
    ok([{ ...trade, fee: 0, amount: 62.5, fillAmount: 62, fillTime: "2022-12-19T10:00-05:00", settlementDate: "2022-12-21", usdCadRate: 1.3, conversionMemo: "c", memo: "m" }]),
    true
  );
  assert.equal(ok([]), false);
  assert.equal(ok(Array(101).fill(trade)), false);
  assert.equal(ok([{ ...trade, type: "swap" }]), false);
  const split = { portfolioAccountID: 1, date: "2022-12-19", type: "split", securityID: 1, splitNew: 1, splitOld: 10 };
  assert.equal(ok([split]), true);
  assert.equal(ok([{ ...split, splitNew: 2.5 }]), false);
  assert.equal(ok([{ ...split, splitOld: 0 }]), false);
  assert.equal(ok([{ ...split, splitNew: 10001 }]), false);
  assert.equal(ok([{ ...trade, date: "2022-02-30" }]), false);
  assert.equal(ok([{ ...trade, shares: -1 }]), false);
  assert.equal(ok([{ ...trade, fee: -1 }]), false);
  assert.equal(ok([{ ...trade, portfolioAccountID: 0 }]), false);
  assert.equal(input.safeParse({ activities: [trade] }).success, false);
});

test("create_portfolio_activities saves the rows under the table's columns, then syncs", async () => {
  const created = mock.method(portfolio, "createActivities", async () => {
    throw new Error("stop before the recorded read");
  });
  await assert.rejects(
    byName("create_portfolio_activities").run(
      { activities: [{ ...trade, amount: 70, memo: "m" }] },
      { ...ctx, today: new Date().toISOString().slice(0, 10) }
    ),
    /stop/
  );
  const [[body], source] = created.mock.calls[0].arguments;
  assert.equal(source, ctx.sourceID);
  assert.equal(body.activityDate, "2022-12-19");
  assert.equal(body.activityType, "buy");
  assert.equal(body.activityQuantity, 2.5);
  assert.equal(body.activityAmount, 70);
  assert.equal(body.activityMemo, "m");
  assert.equal(body.activityFee, undefined);
});

test("a split's ratio goes to the table's columns", async () => {
  const created = mock.method(portfolio, "createActivities", async () => {
    throw new Error("stop before the recorded read");
  });
  await assert.rejects(
    byName("create_portfolio_activities").run(
      {
        activities: [
          { portfolioAccountID: 1, date: "2022-12-19", type: "split", securityID: 1, splitNew: 2, splitOld: 1 },
        ],
      },
      { ...ctx, today: new Date().toISOString().slice(0, 10) }
    ),
    /stop/
  );
  const [[body]] = created.mock.calls[0].arguments;
  assert.equal(body.activityType, "split");
  assert.equal(body.activitySplitNew, 2);
  assert.equal(body.activitySplitOld, 1);
  assert.equal(body.activityAmount, undefined);
});

test("a change that syncs Net Worth checks today before it changes anything", async () => {
  const created = mock.method(portfolio, "createActivities", async () => [1]);
  const synced = mock.method(netWorthLink, "syncLinked", async () => ({}));
  await assert.rejects(
    byName("create_portfolio_activities").run(
      { activities: [trade] },
      { ...ctx, today: "2001-01-01" }
    ),
    /today's local date/
  );
  assert.equal(created.mock.callCount(), 0);
  assert.equal(synced.mock.callCount(), 0);
});

test("a failed Net Worth sync doesn't report a saved change as failed", async () => {
  const { portfolioFunding } = require("../db/queries");
  mock.method(portfolioFunding, "linkFunding", async () => ({ ok: true }));
  mock.method(netWorthLink, "syncLinked", async () => {
    throw new Error("sync failed");
  });
  mock.method(console, "error", () => {});
  const result = await byName("link_funding_envelope").run(
    { portfolioAccountID: 1, categoryID: 5 },
    ctx
  );
  assert.deepEqual(result, { ok: true });
  assert.equal(console.error.mock.callCount(), 1);
});

test("update_portfolio_activity can clear a value, and an activity needs its ID", () => {
  const input = byName("update_portfolio_activity").input;
  const base = { summary: "s", activityID: 5 };
  assert.equal(input.safeParse({ ...base, amount: null, memo: null, fee: null }).success, true);
  assert.equal(input.safeParse({ summary: "s", amount: 5 }).success, false);
  // A budget row's activityID is null: it can't be sent
  assert.equal(input.safeParse({ ...base, activityID: null }).success, false);
  assert.equal(input.safeParse({ ...base, shares: null }).success, false);
});

test("delete_portfolio_activities takes 1 to 100 different IDs", () => {
  const input = byName("delete_portfolio_activities").input;
  const ok = (activityIDs) => input.safeParse({ summary: "s", activityIDs }).success;
  assert.equal(ok([1, 2]), true);
  assert.equal(ok(Array.from({ length: 100 }, (_, index) => index + 1)), true);
  assert.equal(ok([]), false);
  assert.equal(ok([1, 1]), false);
  assert.equal(ok([null]), false);
  assert.equal(ok(Array.from({ length: 101 }, (_, index) => index + 1)), false);
});

test("the other change tools check their arguments", () => {
  const accepts = (name, args) =>
    assert.equal(byName(name).input.safeParse({ summary: "s", ...args }).success, true, name);
  const refuses = (name, args) =>
    assert.equal(byName(name).input.safeParse({ summary: "s", ...args }).success, false, name);
  accepts("create_investment_account", { portfolioAccountName: "TFSA", startingBalance: 100 });
  refuses("create_investment_account", { portfolioAccountName: "TFSA", startingBalance: -1 });
  refuses("create_investment_account", {});
  accepts("update_investment_account", { portfolioAccountID: 1, portfolioAccountHidden: true });
  refuses("update_investment_account", { portfolioAccountName: "x" });
  accepts("delete_investment_account", { portfolioAccountID: 1 });
  accepts("add_security", { securitySymbol: "VFV.TO", securityName: "Vanguard", securityCurrency: "CAD" });
  refuses("add_security", { securitySymbol: "VFV.TO", securityName: "Vanguard", securityCurrency: "EUR" });
  accepts("set_closing_price", { securityID: 1, date: "2022-12-19", price: 25.5 });
  refuses("set_closing_price", { securityID: 1, date: "2022-12-19", price: 0 });
  accepts("refresh_portfolio_prices", {});
  accepts("link_funding_envelope", { portfolioAccountID: 1, categoryID: 5 });
  refuses("link_funding_envelope", { portfolioAccountID: 1 });
  accepts("unlink_funding_envelope", { portfolioAccountID: 1 });
  accepts("link_net_worth_item", { portfolioAccountID: 1, netWorthCatID: 2, token: "abc" });
  refuses("link_net_worth_item", { portfolioAccountID: 1, netWorthCatID: 2 });
  accepts("unlink_net_worth_item", { portfolioAccountID: 1 });
});

test("set_closing_price refuses a security that isn't saved", async () => {
  mock.method(portfolio, "readSecurities", async () => [{ securityID: 1 }]);
  await assert.rejects(
    byName("set_closing_price").run(
      { securityID: 9, date: "2022-12-19", price: 5 },
      { ...ctx, today: new Date().toISOString().slice(0, 10) }
    ),
    /isn't saved/
  );
});

test("only delete tools and the Net Worth link are destructive", () => {
  const portfolioWrites = [
    "create_portfolio_activities",
    "update_portfolio_activity",
    "create_investment_account",
    "update_investment_account",
    "add_security",
    "set_closing_price",
    "refresh_portfolio_prices",
    "link_funding_envelope",
    "unlink_funding_envelope",
    "unlink_net_worth_item",
  ];
  for (const name of portfolioWrites)
    assert.equal(byName(name).destructive, undefined, name);
  assert.equal(byName("link_net_worth_item").destructive, true);
  assert.equal(byName("delete_portfolio_activities").destructive, true);
  assert.equal(byName("delete_investment_account").destructive, true);
});

test("the browser tools reach the Portfolio's Activity tab and grid", () => {
  const open = byName("open_page").input;
  assert.equal(open.safeParse({ page: "portfolio" }).success, true);
  assert.equal(open.safeParse({ page: "portfolio_activity" }).success, true);
  const view = byName("set_grid_view").input;
  assert.equal(
    view.safeParse({
      grid: "portfolio_activity",
      filters: [{ column: "activityType", operator: "is", value: "Buy" }],
      aggregation: { activityAmount: "sum" },
    }).success,
    true
  );
  // The holdings grid stays out: its pinned total doesn't follow a filter
  assert.equal(view.safeParse({ grid: "portfolio_holdings" }).success, false);
});

test("refresh_portfolio_prices forces the fetch unless the MCP token is read-only", async () => {
  const prices = require("../db/queries/PortfolioPrices.queries");
  const refresh = mock.method(prices, "refreshPrices", async () => ({ failed: [] }));
  mock.method(netWorthLink, "syncLinked", async () => {});
  const tool = byName("refresh_portfolio_prices");
  // MCP lets a budget:read token call it; every other change needs budget:write
  assert.equal(tool.mcpScope, "budget:read");
  assert.deepEqual(
    tools.filter((other) => other.mcpScope).map((other) => other.name),
    ["refresh_portfolio_prices"],
  );

  await tool.run({}, ctx); // the chat
  await tool.run({}, { ...ctx, readOnly: false }); // MCP with budget:write
  await tool.run({}, { ...ctx, readOnly: true }); // MCP, read only
  assert.deepEqual(
    refresh.mock.calls.map((call) => call.arguments[1]),
    [true, true, false],
  );
});
