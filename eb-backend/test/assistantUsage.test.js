// What is counted of the assistant's use on the hosted households
// (docs/code/usage.md), with a fake db/db.js that records each query and the
// scripted model. The SQL itself runs in the e2e tests, whose backend counts.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { generateText, streamText, tool, jsonSchema } = require("ai");

const calls = [];
let querySql;
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { querySql: (...query) => querySql(...query) },
};

const { modelSettings } = require("../Assistant/model");
const { addStep } = require("../db/queries/AssistantUsage.queries");

const HOSTED = { ASSISTANT_PROVIDER: "mock", USAGE_ANALYTICS: "1" };
const shared = { id: "env", kind: "anthropic", name: "the-model" };
const web_search = tool({ type: "provider", id: "test.search", args: {}, inputSchema: jsonSchema({}), isProviderExecuted: true });

beforeEach(() => {
  calls.length = 0;
  querySql = async (_sql, values) => void calls.push(values);
});

test("each call on the shared key adds its tokens and searches, and no text", async () => {
  const result = streamText({
    ...modelSettings(shared, HOSTED),
    prompt: "search the web for my secret plans",
    tools: { web_search },
  });
  await result.consumeStream();
  await generateText({ ...modelSettings(shared, HOSTED), prompt: "Summarize the conversation below: secret plans" });
  // Model, input, cached input, cache write, output, searches
  assert.deepEqual(calls, [
    ["the-model", 5, 0, 0, 5, 1],
    ["the-model", 5, 0, 0, 5, 0],
  ]);
});

test("a household's own provider isn't counted, nor anything where usage isn't", () => {
  assert.equal(modelSettings({ ...shared, id: "3" }, HOSTED).onStepEnd, undefined);
  assert.equal(modelSettings(shared, { ASSISTANT_PROVIDER: "mock" }).onStepEnd, undefined);
});

test("cached tokens are kept apart, and only real searches count", async () => {
  const search = (action) => ({ toolName: "web_search", output: { action } });
  await addStep("m", {
    usage: { inputTokens: 100, outputTokens: 7, inputTokenDetails: { cacheReadTokens: 60, cacheWriteTokens: 30 } },
    toolResults: [
      search({ type: "search", queries: ["a", "b"] }),
      search({ type: "search" }),
      search({ type: "openPage", url: "https://example.com" }),
      { toolName: "list_accounts", output: [] },
    ],
  });
  assert.deepEqual(calls, [["m", 100, 60, 30, 7, 3]]);
});

test("a reply doesn't fail when its usage can't be saved", async (t) => {
  const error = t.mock.method(console, "error", () => {});
  querySql = async () => {
    throw new Error("no database");
  };
  const { text } = await generateText({ ...modelSettings(shared, HOSTED), prompt: "hello" });
  assert.ok(text);
  assert.equal(error.mock.callCount(), 1);
});
