const test = require("node:test");
const assert = require("node:assert/strict");
const { MAX_MODEL_MESSAGES, historyForModel, newestMessages } = require("../Assistant/modelHistory");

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

test("a question the user answered by typing gets a result that points to their message", () => {
  const ask = (state, output) => ({
    id: "a",
    role: "assistant",
    parts: [{ type: "tool-ask_question", toolCallId: "c2", state, input: { question: "Which?" }, ...(output && { output }) }],
  });
  const [, typed] = historyForModel([user("q"), ask("input-available"), user("Neither")]);
  assert.equal(typed.parts[0].state, "output-available");
  assert.deepEqual(typed.parts[0].output.answers, []);
  assert.match(typed.parts[0].output.note, /next message is the reply/);

  const tapped = ask("output-available", { answers: ["Rent"] });
  assert.deepEqual(historyForModel([user("q"), tapped]), [user("q"), tapped]);
});

const reply = (text) => ({ id: `a-${text}`, role: "assistant", parts: [{ type: "text", text }] });
const chat = (turns) => Array.from({ length: turns }, (_, index) => [user(`q${index}`), reply(`a${index}`)]).flat();

test("a chat within the limit goes to the model whole", () => {
  const messages = chat(MAX_MODEL_MESSAGES / 2);
  assert.deepEqual(newestMessages(messages), { messages, leftOut: false });
});

test("a long chat goes to the model as its newest messages, starting with a question", () => {
  const messages = [...chat(40), user("last")];
  const { messages: newest, leftOut } = newestMessages(messages);
  assert.equal(leftOut, true);
  assert.equal(newest[0].role, "user");
  assert.ok(newest.length <= MAX_MODEL_MESSAGES);
  assert.deepEqual(newest.at(-1), user("last"));
  assert.deepEqual(newest, messages.slice(-newest.length));
});

test("past web searches are left out, the answer after them stays", () => {
  const search = {
    type: "tool-web_search",
    toolCallId: "s1",
    state: "output-available",
    input: { query: "xeqt holdings" },
    output: [{ url: "https://example.com", title: "Example", pageAge: null }],
    providerExecuted: true,
  };
  const answer = { type: "text", text: "XEQT holds about 9,000 stocks." };
  const reply = { id: "a", role: "assistant", parts: [{ type: "step-start" }, search, answer] };
  assert.deepEqual(historyForModel([user("q"), reply])[1].parts, [{ type: "step-start" }, answer]);
});
