const test = require("node:test");
const assert = require("node:assert/strict");
const { historyForModel } = require("../Assistant/modelHistory");

const user = (text) => ({ id: text, role: "user", parts: [{ type: "text", text }] });
const reasoning = (text, state = "done") => ({ type: "reasoning", text, state });
const tool = { type: "tool-list_accounts", toolCallId: "c1", state: "output-available", input: {}, output: [] };

test("reasoning followed by a tool call or an answer is kept", () => {
  const reply = {
    id: "a",
    role: "assistant",
    parts: [
      { type: "step-start" },
      reasoning("look up"),
      tool,
      { type: "step-start" },
      reasoning("answer"),
      { type: "text", text: "You have 3 accounts." },
    ],
  };
  assert.deepEqual(historyForModel([user("q"), reply]), [user("q"), reply]);
});

test("a reply cut off while reasoning loses the unanswered reasoning", () => {
  const reply = {
    id: "a",
    role: "assistant",
    parts: [
      { type: "step-start" },
      reasoning("look up"),
      tool,
      { type: "step-start" },
      reasoning("thinking"),
      reasoning("still thinking", "streaming"),
    ],
  };
  const [, cleaned] = historyForModel([user("q"), reply]);
  assert.deepEqual(cleaned.parts, [{ type: "step-start" }, reasoning("look up"), tool, { type: "step-start" }]);
});

test("assistant messages with no answer or tool call are left out", () => {
  const messages = [
    user("q"),
    { id: "a1", role: "assistant", parts: [] },
    user("continue"),
    { id: "a2", role: "assistant", parts: [{ type: "step-start" }, reasoning("hmm", "streaming")] },
    user("again"),
  ];
  assert.deepEqual(historyForModel(messages), [user("q"), user("continue"), user("again")]);
});

test("a call waiting for approval keeps the reasoning before it", () => {
  const waiting = { ...tool, state: "approval-responded", approval: { id: "p", approved: true } };
  const reply = { id: "a", role: "assistant", parts: [{ type: "step-start" }, reasoning("add it"), waiting] };
  assert.deepEqual(historyForModel([user("add"), reply]), [user("add"), reply]);
});
