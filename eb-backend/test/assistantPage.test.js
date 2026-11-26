// The page the chat panel sends with each request (Assistant/pageContext.js):
// the check, the line the model gets, and the prompt's rules for it.
const test = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../Assistant/tools");
const { guideSection } = require("../Assistant/tools/guides");
const {
  PAGES,
  PAGE_LINE_PREFIX,
  checkPage,
  pageLine,
  withPageLine,
} = require("../Assistant/pageContext");
const { systemPrompt } = require("../Assistant/systemPrompt");

const page = (more) => ({ name: "transactions", path: "/transactions", layout: "beside", ...more });

test("a missing page is fine and a good one is kept", () => {
  assert.equal(checkPage(undefined), undefined);
  assert.deepEqual(checkPage(page()), page());
  assert.deepEqual(checkPage(page({ name: null, path: "/nowhere" })), page({ name: null, path: "/nowhere" }));
  for (const layout of ["covers", "beside", "beside-cards"])
    assert.equal(checkPage(page({ layout })).layout, layout);
});

test("a malformed page is a 400", () => {
  const bad = [
    null,
    "transactions",
    [],
    {},
    page({ name: "login" }),
    page({ name: undefined }),
    page({ path: "transactions" }),
    page({ path: `/${"x".repeat(500)}` }),
    page({ path: 5 }),
    page({ layout: "side" }),
    page({ extra: true }),
  ];
  for (const value of bad)
    assert.throws(
      () => checkPage(value),
      (error) => error.status === 400 && /Invalid page/.test(error.message),
      JSON.stringify(value),
    );
});

test("the pages are open_page's, and each names a section the guide has", () => {
  const openPage = tools.find(({ name }) => name === "open_page");
  assert.deepEqual(Object.keys(PAGES).sort(), [...openPage.input.shape.page.options].sort());
  for (const { section } of Object.values(PAGES)) assert.ok(guideSection(section), section);
  // Settings' tabs with their own section
  for (const path of ["/settings", "/settings/accounts", "/settings/users", "/settings/assistant"])
    assert.ok(guideSection(/section for it is "([^"]+)"/.exec(pageLine(page({ name: "settings", path })))[1]));
});

test("the page line says the page, its address, the layout and the guide's section", () => {
  assert.equal(
    pageLine(page()),
    `${PAGE_LINE_PREFIX} They're on Transactions (open_page name "transactions"; address /transactions). ` +
      "The chat sits beside the page; both are in view. " +
      'The user guide\'s section for it is "Transactions" (read_user_guide).',
  );
  const portfolio = pageLine(
    page({ name: "portfolio_activity", path: "/portfolio?tab=activity&account=2", layout: "covers" }),
  );
  assert.match(portfolio, /They're on the Portfolio's Activity tab/);
  assert.match(portfolio, /account=2: investment account 2 \(portfolioAccountID\)\)/);
  assert.match(portfolio, /covers the whole screen \(a phone\)/);
  assert.match(portfolio, /section for it is "Portfolio"/);
  const dashboard = pageLine(page({ name: "dashboard", path: "/?endDate=2022-11", layout: "beside-cards" }));
  assert.match(dashboard, /the Dashboard .*: month 2022-11\)/);
  assert.match(dashboard, /tables show as cards/);
  assert.match(
    pageLine(page({ name: "settings", path: "/settings/users" })),
    /Settings > Users .*section for it is "Users and passkeys"/,
  );
  assert.match(pageLine(page({ name: "settings", path: "/settings" })), /Settings > Budget Config/);
  assert.match(pageLine(page({ name: null, path: "/nowhere" })), /a page open_page can't open \(address \/nowhere\)/);
});

test("the line goes on the newest user message only, and nothing without a page", () => {
  const messages = [
    { id: "1", role: "user", parts: [{ type: "text", text: "first" }] },
    { id: "2", role: "assistant", parts: [{ type: "text", text: "ok" }] },
    { id: "3", role: "user", parts: [{ type: "text", text: "where am i" }] },
    { id: "4", role: "assistant", parts: [{ type: "tool-open_page", toolCallId: "a" }] },
  ];
  const sent = withPageLine(messages, page());
  assert.deepEqual(sent[0], messages[0]);
  assert.deepEqual(sent[3], messages[3]);
  assert.deepEqual(sent[2].parts, [
    { type: "text", text: "where am i" },
    { type: "text", text: pageLine(page()) },
  ]);
  // The saved conversation keeps the messages as they came
  assert.equal(messages[2].parts.length, 1);
  assert.equal(withPageLine(messages, undefined), messages);
});

const promptWith = (approval) =>
  systemPrompt({ today: "2022-12-20", approval, household: { speaker: "kim", members: ["kim"] } });

test("the prompt has a rule for each layout and none of the page itself", () => {
  const prompt = promptWith("ask");
  assert.match(prompt, /ends with a line starting "\[The user's screen\]"/);
  assert.match(prompt, /covers the whole screen \(a phone\).*answer in the chat \(show_chart, short lists\)/);
  assert.match(prompt, /sits beside the page, work on the page's table/);
  assert.match(prompt, /tables show as cards, filtering and sorting .* draw charts in the chat with show_chart/);
  assert.match(prompt, /refers to what's on their screen .* call read_screen instead of guessing/);
  assert.doesNotMatch(prompt, /They're on /);
});

test("moving to another page is asked first only while changes wait for Approve", () => {
  assert.match(promptWith("ask"), /Before open_page takes the user off the page they're on, ask/);
  assert.match(promptWith("ask"), /unless they asked to see something/);
  assert.doesNotMatch(promptWith("allow"), /Before open_page takes the user off/);
  assert.match(promptWith("allow"), /open it with open_page; no need to ask first/);
});
