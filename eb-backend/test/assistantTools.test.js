// Checks the assistant's tool registry without a database: every tool is
// well-formed and its zod input accepts good arguments and refuses bad ones.
const test = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../Assistant/tools");

const byName = (name) => tools.find((tool) => tool.name === name);

test("every tool has a name, description, zod input, readOnly and run", () => {
  assert.ok(tools.length > 0);
  for (const tool of tools) {
    assert.match(tool.name, /^[a-z]+(_[a-z]+)*$/, tool.name);
    assert.ok(tool.description.length > 40, `${tool.name} description`);
    assert.equal(typeof tool.input.safeParse, "function", tool.name);
    assert.equal(typeof tool.run, "function", tool.name);
    assert.equal(tool.readOnly, true, `${tool.name} must be readOnly`);
  }
});

test("tool names are unique", () => {
  const names = tools.map((tool) => tool.name);
  assert.equal(new Set(names).size, names.length);
});

test("inputs accept valid examples", () => {
  const valid = {
    list_accounts: {},
    list_envelopes: {},
    list_vendors: {},
    got_paid_preview: {},
    budget_month: { date: "2022-12-20" },
    find_transactions: {
      from: "2022-12-01",
      to: "2022-12-31",
      accountID: 1,
      categoryID: 5,
      vendorID: 1,
      text: "shop",
      minAmount: -200,
      maxAmount: -1.5,
      limit: 200,
    },
    spending_summary: { groupBy: "envelope", from: "2022-09-01" },
    list_envelope_transfers: { categoryID: 3, limit: 10 },
    net_worth: {},
    account_reports: { endDate: "2022-12-31", months: 6 },
  };
  assert.deepEqual(Object.keys(valid).sort(), tools.map((t) => t.name).sort());
  for (const [name, args] of Object.entries(valid))
    assert.ok(byName(name).input.safeParse(args).success, name);
});

test("inputs refuse bad dates, IDs, limits and groupings", () => {
  const refuses = (name, args) =>
    assert.equal(byName(name).input.safeParse(args).success, false, name);
  refuses("find_transactions", { from: "2022-02-30" });
  refuses("find_transactions", { to: "12/20/2022" });
  refuses("find_transactions", { limit: 500 });
  refuses("find_transactions", { limit: 0 });
  refuses("find_transactions", { accountID: 0 });
  refuses("find_transactions", { categoryID: 1.5 });
  refuses("find_transactions", { text: "x".repeat(101) });
  refuses("spending_summary", { groupBy: "category" });
  refuses("spending_summary", {});
  refuses("budget_month", {});
  refuses("budget_month", { date: "2022-12" });
  refuses("list_envelope_transfers", { categoryID: "5" });
  refuses("account_reports", { months: 61 });
});

test("a bad date gives a message that names the field", () => {
  const result = byName("find_transactions").input.safeParse({
    from: "yesterday",
  });
  assert.match(result.error.issues[0].message, /from must be a real date/);
});
