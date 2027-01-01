// Checks the assistant's tool registry without a database: every tool is
// well-formed and its zod input accepts good arguments and refuses bad ones.
const test = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../Assistant/tools");
const { systemPrompt } = require("../Assistant/systemPrompt");

const byName = (name) => tools.find((tool) => tool.name === name);

test("every tool has a name, description, zod input, readOnly and run", () => {
  assert.ok(tools.length > 0);
  for (const tool of tools) {
    assert.match(tool.name, /^[a-z]+(_[a-z]+)*$/, tool.name);
    assert.ok(tool.description.length > 40, `${tool.name} description`);
    assert.equal(typeof tool.input.safeParse, "function", tool.name);
    // A browser tool is run by the chat panel, so it has no run()
    assert.equal(typeof tool.run, tool.browser ? "undefined" : "function", tool.name);
    assert.equal(typeof tool.readOnly, "boolean", `${tool.name} readOnly`);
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
    list_envelope_groups: {},
    list_frequencies: {},
    list_net_worth_items: {},
    list_net_worth_entries: { netWorthCatID: 2 },
    list_loans: {},
    got_paid_preview: {},
    budget_month: { date: "2022-12-20" },
    check_statement: {
      accountID: 1,
      transactions: [{ date: "2022-12-20", amount: -4.5, memo: "CAFE 12" }],
    },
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
    get_portfolio: { date: "2022-12-20", portfolioAccountID: 1 },
    get_holding: { securityID: 2, portfolioAccountID: 1, date: "2022-12-20" },
    list_portfolio_activity: {
      portfolioAccountID: 1,
      securityID: 2,
      type: "buy",
      from: "2022-01-01",
      to: "2022-12-31",
      limit: 200,
    },
    portfolio_value_history: { from: "2022-01-01", interval: "day" },
    list_securities: {},
    search_securities: { query: "XEQT.TO" },
    preview_funding_envelope: { portfolioAccountID: 1, categoryID: 5 },
    preview_net_worth_link: { portfolioAccountID: 1, netWorthCatID: 2 },
    search_memory: { query: "coffee budget" },
    read_setup_guide: {},
    read_user_guide: {},
    open_page: { page: "net_worth" },
    set_grid_view: {
      grid: "transactions",
      filters: [{ column: "transactionAmt", operator: ">", value: 100 }],
      sorting: [{ column: "transactionDate", direction: "desc" }],
      grouping: ["categoryID"],
      aggregation: { transactionAmt: "sum" },
      chart: { type: "column", dimensions: ["month"], values: ["spent"] },
    },
    read_screen: {},
    list_suggested_transactions: {},
    ask_question: {
      question: "Which envelope?",
      options: [{ label: "Groceries", detail: "$212 left", recommended: true }, { label: "Dining Out" }],
    },
    start_tour: { tour: "accounts" },
    show_chart: {
      kind: "pie",
      labels: ["Groceries", "Rent"],
      series: [{ name: "Spent", values: [250, 1200] }],
    },
  };
  const readTools = tools.filter((tool) => tool.readOnly).map((t) => t.name);
  assert.deepEqual(Object.keys(valid).sort(), readTools.sort());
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
  refuses("get_portfolio", { date: "2022-13-01" });
  refuses("list_portfolio_activity", { type: "swap" });
  refuses("list_portfolio_activity", { limit: 500 });
  refuses("portfolio_value_history", { interval: "week" });
  refuses("search_securities", { query: "" });
  refuses("preview_funding_envelope", { portfolioAccountID: 1 });
  refuses("preview_net_worth_link", { portfolioAccountID: 1 });
  refuses("open_page", { page: "login" });
  refuses("set_grid_view", { grid: "accounts" });
  refuses("set_grid_view", { grid: "transactions", aggregation: { transactionAmt: "median" } });
  refuses("set_grid_view", { grid: "transactions", chart: { type: "donut", dimensions: ["month"], values: ["spent"] } });
  refuses("set_grid_view", { grid: "transactions", chart: { type: "bar", dimensions: [], values: ["spent"] } });
  refuses("show_chart", { kind: "donut", labels: ["a"], series: [{ name: "s", values: [1] }] });
  // A question needs a choice, and answers that differ
  refuses("ask_question", { question: "Go on?", options: [{ label: "Yes" }] });
  refuses("ask_question", { question: "Which?", options: [{ label: "Rent" }, { label: "Rent" }] });
  // One value per label in every series
  refuses("show_chart", { kind: "bar", labels: ["a", "b"], series: [{ name: "s", values: [1] }] });
});

test("browser tools are read-only, so they never ask for approval", () => {
  const browserTools = tools.filter((tool) => tool.browser);
  assert.deepEqual(browserTools.map((tool) => tool.name).sort(), [
    "ask_question",
    "list_suggested_transactions",
    "open_page",
    "read_screen",
    "set_grid_view",
    "show_chart",
    "start_tour",
  ]);
  for (const tool of browserTools) assert.equal(tool.readOnly, true, tool.name);
});

test("the prompt asks for a chart or the table instead of listing numbers or rows", () => {
  const prompt = systemPrompt({ today: "2022-12-20", approval: "ask", household: { speaker: "kim", members: ["kim"] } });
  assert.match(prompt, /compares amounts .* draw it instead of listing the numbers/);
  assert.match(prompt, /set_grid_view's chart\) when the data is the user's transactions, otherwise show_chart/);
  assert.match(prompt, /open_page and set_grid_view instead of listing them/);
  assert.match(prompt, /Want that as a chart\?/);
  assert.match(prompt, /A single number or a short answer stays text/);
});

test("the prompt says when to ask on a card, and when not to", () => {
  const prompt = systemPrompt({ today: "2022-12-20", approval: "ask", household: { speaker: "kim", members: ["kim"] } });
  assert.match(prompt, /ask with ask_question instead of writing the question in your text/);
  assert.match(prompt, /don't depend on each other, ask them together/);
  assert.match(prompt, /Look things up first, so the answers are their real envelopes/);
  assert.match(prompt, /Don't use ask_question for what you can look up/);
  assert.match(prompt, /When the answer is open .* ask in text/);
});

test("the prompt keeps budget rows read-only and enters a split as a split", () => {
  const prompt = systemPrompt({ today: "2022-12-20", approval: "ask", household: { speaker: "kim", members: ["kim"] } });
  assert.match(prompt, /fromBudget come from a funding envelope/);
  assert.match(prompt, /stock split is a split activity/);
  assert.match(prompt, /never a sell and a buy/);
  assert.match(prompt, /splitHints, tell the user/);
  assert.match(prompt, /before link_net_worth_item call preview_net_worth_link/);
});

test("a bad date gives a message that names the field", () => {
  const result = byName("find_transactions").input.safeParse({
    from: "yesterday",
  });
  assert.match(result.error.issues[0].message, /from must be a real date/);
});

test("tool names are unique", () => {
  const names = tools.map((tool) => tool.name);
  assert.equal(new Set(names).size, names.length);
});

// Not a delete, but it replaces the manual entries the preview listed
const DESTRUCTIVE_EXCEPTIONS = ["link_net_worth_item"];

test("every tool that changes data asks for a summary and deletes are destructive", () => {
  // The memory notes run without approval and have no summary (see below)
  const writes = tools.filter((tool) => !tool.readOnly && tool.approval !== false);
  assert.ok(writes.length >= 24);
  for (const tool of writes) {
    assert.ok(tool.input.shape.summary, `${tool.name} has a summary`);
    assert.equal(tool.input.safeParse({}).success, false, tool.name);
    assert.equal(
      tool.destructive === true,
      tool.name.startsWith("delete_") ||
        DESTRUCTIVE_EXCEPTIONS.includes(tool.name),
      `${tool.name} destructive flag`
    );
  }
  for (const tool of tools.filter((tool) => tool.readOnly))
    assert.equal(tool.input.shape.summary, undefined, tool.name);
});

test("a write tool's arguments are checked before anything runs", () => {
  const create = byName("create_transaction").input;
  const good = {
    summary: "Add a $40.00 transaction",
    date: "2022-12-20",
    amount: -40,
    accountID: 1,
    categoryID: 3,
  };
  assert.equal(create.safeParse(good).success, true);
  assert.equal(create.safeParse({ ...good, summary: undefined }).success, false);
  assert.equal(create.safeParse({ ...good, date: "20/12/2022" }).success, false);
  assert.equal(create.safeParse({ ...good, accountID: 0 }).success, false);
  const clearMemo = { summary: "Clear the memo", transactionID: 5, memo: null };
  assert.equal(byName("update_transaction").input.safeParse(clearMemo).success, true);
});

test("a loan needs all its terms, and a change only what changes", () => {
  const loan = {
    summary: "Work out the Mortgage's balance",
    netWorthCatID: 2,
    kind: "fixedMortgage",
    ratePercent: 4.79,
    payment: 1822.62,
    paymentsPerYear: 12,
    paymentDate: "2023-01-01",
  };
  const accepts = (tool, args) => byName(tool).input.safeParse(args).success;
  assert.equal(accepts("set_up_loan", loan), true);
  assert.equal(accepts("set_up_loan", { ...loan, payment: undefined }), false);
  assert.equal(accepts("set_up_loan", { ...loan, paymentsPerYear: 13 }), false);
  assert.equal(accepts("set_up_loan", { ...loan, ratePercent: 101 }), false);
  const change = { summary: "New rate", netWorthCatID: 2, ratePercent: 5 };
  assert.equal(accepts("update_loan", change), true);
  assert.equal(accepts("update_loan", { ...change, paymentDate: "soon" }), false);
});

test("a suggested transaction is skipped or restored by its key, for a date or for good", () => {
  const summary = "Leave out Hydro on 2022-12-20";
  const one = { suggestionKey: "v1:c3:a1:-", name: "Hydro", date: "2022-12-20" };
  const accepts = (name, suggestion) =>
    byName(name).input.safeParse({ summary, suggestions: [suggestion].flat() }).success;
  for (const name of ["skip_suggested_transactions", "restore_suggested_transactions"]) {
    assert.equal(accepts(name, one), true);
    assert.equal(accepts(name, { ...one, date: null }), true);
    // Never is said outright, not by leaving the date out
    assert.equal(accepts(name, { ...one, date: undefined }), false);
    assert.equal(accepts(name, { ...one, date: "soon" }), false);
    assert.equal(accepts(name, { ...one, suggestionKey: "" }), false);
    assert.equal(accepts(name, []), false);
  }
});

test("read_setup_guide is read-only and returns the guide", async () => {
  const tool = byName("read_setup_guide");
  assert.equal(tool.readOnly, true);
  assert.equal(tool.input.safeParse({}).success, true);
  const { guide } = await tool.run({}, {});
  assert.match(guide, /^# First-time budget setup/);
  assert.match(guide, /import_transactions/);
});
