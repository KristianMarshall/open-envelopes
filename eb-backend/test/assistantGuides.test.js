// The assistant's copy of the user guide (Assistant/guides/user-guide.md) and
// what is made from it: read_user_guide, and "The idea" in the system prompt.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const tools = require("../Assistant/tools");
const { userGuide, guideSection } = require("../Assistant/tools/guides");
const { systemPrompt } = require("../Assistant/systemPrompt");

const DOCS_GUIDE = path.join(__dirname, "../../docs/user/guide.md");
const COPY = path.join(__dirname, "../Assistant/guides/user-guide.md");

// The backend's image has no docs/, so the check runs in a checkout only
test(
  "the backend's guide is a copy of docs/user/guide.md",
  { skip: !fs.existsSync(DOCS_GUIDE) && "docs/user/guide.md isn't here" },
  () => {
    assert.equal(
      fs.readFileSync(COPY, "utf8"),
      fs.readFileSync(DOCS_GUIDE, "utf8"),
      "Copy docs/user/guide.md to eb-backend/Assistant/guides/user-guide.md",
    );
  },
);

test("read_user_guide is read-only and returns the guide without its images", async () => {
  const tool = tools.find(({ name }) => name === "read_user_guide");
  assert.equal(tool.readOnly, true);
  assert.equal(tool.browser, undefined);
  assert.equal(tool.input.safeParse({}).success, true);
  const { guide } = await tool.run({}, {});
  assert.match(guide, /^# How to use Envelope Budget/);
  assert.match(guide, /## Transactions/);
  assert.doesNotMatch(guide, /!\[/);
  assert.doesNotMatch(guide, /\n\n\n/);
});

test("a section is found by its heading, and a missing one throws", () => {
  assert.match(guideSection("The idea"), /Available to\s+Budget/);
  assert.doesNotMatch(guideSection("The idea"), /^##/m);
  assert.throws(() => guideSection("No such section"), /no section "No such section"/);
  assert.equal(userGuide.includes("## The idea"), true);
});

test("the guide's idea is in the system prompt, with the rule to read the guide", () => {
  const prompt = systemPrompt({
    today: "2022-12-20",
    approval: "ask",
    household: { speaker: "kim", members: ["kim"] },
  });
  assert.ok(prompt.includes(guideSection("The idea")));
  assert.match(prompt, /how to do something in it, call read_user_guide/);
});
