// A scripted language model for ASSISTANT_PROVIDER=mock (the e2e tests; the AI
// SDK's own test model). It reads only the newest message of the prompt:
//   a read tool's result     -> answers in text, saying how many items came back
//   a denied tool call       -> says nothing was changed
//   a change's result        -> says it was made
//   "add vendor <name>"      -> calls create_vendor (a change: needs approval)
//   "delete vendor <id>"     -> calls delete_vendor
//   "remember <text>"        -> calls remember with kind preference (no approval)
//   "Summarize the conversation below" (the summary call, answered by
//                               doGenerate) -> a canned summary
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

const toolChunks = (toolName, input = {}) => [
  {
    type: "tool-call",
    toolCallId: `mock-${toolName}-${Date.now()}`,
    toolName,
    input: JSON.stringify(input),
  },
  finish("tool-calls"),
];

const script = (prompt) => {
  const last = prompt[prompt.length - 1];
  if (last.role === "tool") {
    const output = last.content.find((part) => part.type === "tool-result")?.output;
    if (output?.type === "execution-denied")
      return textChunks("Okay, I did not change anything.");
    if (output?.type !== "json") return textChunks("The lookup failed.");
    if (!Array.isArray(output.value)) return textChunks("Done, the change was made.");
    const count = output.value.length;
    return textChunks(`The lookup returned ${count} item(s).`);
  }
  const text = last.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join(" ");
  if (/boom/i.test(text)) throw new Error("mock model failure");
  const note = /^remember (.+)/i.exec(text);
  if (note) return toolChunks("remember", { kind: "preference", text: note[1] });
  const add = /add vendor (.+)/i.exec(text);
  if (add)
    return toolChunks("create_vendor", {
      summary: `Add the vendor ${add[1]}`,
      vendorName: add[1],
    });
  const remove = /delete vendor (\d+)/i.exec(text);
  if (remove)
    return toolChunks("delete_vendor", {
      summary: `Delete vendor ${remove[1]}`,
      vendorID: Number(remove[1]),
    });
  if (/accounts/i.test(text)) return toolChunks("list_accounts");
  if (/vendors/i.test(text)) return toolChunks("list_vendors");
  return textChunks("I can look up your accounts or vendors.");
};

// The text of the newest message of a prompt
const lastText = (prompt) =>
  prompt[prompt.length - 1].content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join(" ");

const MOCK_SUMMARY = "Mock summary of the conversation.";

const createMockModel = () =>
  new MockLanguageModelV4({
    // generateText (the conversation summary) takes this path
    doGenerate: async ({ prompt }) => ({
      content: [
        {
          type: "text",
          text: lastText(prompt).startsWith("Summarize the conversation below")
            ? MOCK_SUMMARY
            : "I can look up your accounts or vendors.",
        },
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
    doStream: async ({ prompt }) => ({
      stream: simulateReadableStream({ chunks: script(prompt), chunkDelayInMs: null }),
    }),
  });

module.exports = { createMockModel };
