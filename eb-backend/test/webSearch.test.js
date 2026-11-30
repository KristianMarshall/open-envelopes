const test = require("node:test");
const assert = require("node:assert/strict");
const { webSearchTool, slimResult, slimSearchResults } = require("../Assistant/webSearch");

test("Anthropic and Azure models get their provider's search, others none", () => {
  assert.equal(webSearchTool({ kind: "anthropic" }).id, "anthropic.web_search_20250305");
  assert.equal(
    webSearchTool({ kind: "openai-compatible", baseURL: "https://res.openai.azure.com/openai/v1" }).id,
    "openai.web_search",
  );
  assert.equal(webSearchTool({ kind: "openai-compatible", baseURL: "http://ollama:11434/v1" }), undefined);
  assert.equal(webSearchTool({ kind: "openai-compatible", baseURL: "https://api.openai.com/v1" }), undefined);
});

test("a search's result keeps each page's address, title and age, not its encrypted text", () => {
  assert.deepEqual(
    slimResult([
      { type: "web_search_result", url: "https://a.ca", title: "A", pageAge: "2 days", encryptedContent: "xyz" },
    ]),
    [{ url: "https://a.ca", title: "A", pageAge: "2 days" }],
  );
  // An error result (not a list) passes as it is
  const error = { type: "web_search_tool_result_error", errorCode: "max_uses_exceeded" };
  assert.equal(slimResult(error), error);
});

test("the stream slims web search results and nothing else", async () => {
  const parts = [
    { type: "tool-result", toolName: "web_search", output: [{ url: "u", title: "t", pageAge: null, encryptedContent: "x" }] },
    { type: "tool-result", toolName: "list_accounts", output: [{ encryptedContent: "kept" }] },
  ];
  const out = [];
  const stream = new ReadableStream({
    start(controller) {
      parts.forEach((part) => controller.enqueue(part));
      controller.close();
    },
  }).pipeThrough(slimSearchResults());
  for await (const part of stream) out.push(part);
  assert.deepEqual(out[0].output, [{ url: "u", title: "t", pageAge: null }]);
  assert.deepEqual(out[1], parts[1]);
});
