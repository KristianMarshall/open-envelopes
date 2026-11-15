// A scripted language model for ASSISTANT_PROVIDER=mock (the e2e tests; the AI
// SDK's own test model). It reads only the newest message of the prompt:
//   a tool result            -> answers in text, saying how many items came back
//   text with "accounts"     -> calls list_accounts
//   text with "vendors"      -> calls list_vendors
//   text with "boom"         -> fails, to show the chat's error line
//   anything else            -> a canned answer
const { MockLanguageModelV4 } = require("ai/test");
const { simulateReadableStream } = require("ai");

const usage = {
  inputTokens: { total: 5, noCache: 5, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const finish = (unified) => ({
  type: "finish",
  finishReason: { unified, raw: undefined },
  usage,
});

const textChunks = (text) => [
  { type: "text-start", id: "t1" },
  ...text.match(/.{1,12}/gs).map((delta) => ({ type: "text-delta", id: "t1", delta })),
  { type: "text-end", id: "t1" },
  finish("stop"),
];

const toolChunks = (toolName) => [
  {
    type: "tool-call",
    toolCallId: `mock-${toolName}-${Date.now()}`,
    toolName,
    input: "{}",
  },
  finish("tool-calls"),
];

const script = (prompt) => {
  const last = prompt[prompt.length - 1];
  if (last.role === "tool") {
    const output = last.content.find((part) => part.type === "tool-result")?.output;
    if (output?.type !== "json") return textChunks("The lookup failed.");
    const count = Array.isArray(output.value) ? output.value.length : 1;
    return textChunks(`The lookup returned ${count} item(s).`);
  }
  const text = last.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join(" ");
  if (/boom/i.test(text)) throw new Error("mock model failure");
  if (/accounts/i.test(text)) return toolChunks("list_accounts");
  if (/vendors/i.test(text)) return toolChunks("list_vendors");
  return textChunks("I can look up your accounts or vendors.");
};

const createMockModel = () =>
  new MockLanguageModelV4({
    doStream: async ({ prompt }) => ({
      stream: simulateReadableStream({ chunks: script(prompt), chunkDelayInMs: null }),
    }),
  });

module.exports = { createMockModel };
