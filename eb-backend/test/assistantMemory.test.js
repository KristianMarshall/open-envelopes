// The assistant's memory without a database: the notes' checks, the prompt
// with its cap, the memory tools' shape and approval flag, and the rule for
// when a conversation needs a new summary.
const test = require("node:test");
const assert = require("node:assert/strict");
const { memoryFromBody } = require("../db/queries/AssistantMemory.queries");
const { chooseNotes, memorySection, MAX_NOTES } = require("../Assistant/memoryPrompt");
const { systemPrompt } = require("../Assistant/systemPrompt");
const { needsSummary, transcript, summaryPrompt, MIN_NEW_MESSAGES } = require("../Assistant/summary");
const { toolApprovalFor } = require("../Assistant/approval");
const tools = require("../Assistant/tools");

const note = (memoryID, memoryKind, memoryText = `note ${memoryID}`) => ({
  memoryID,
  memoryKind,
  memoryText,
});

test("a note needs a known kind and text of at most 500 characters", () => {
  assert.deepEqual(
    memoryFromBody({ memoryKind: "goal", memoryText: "  Vacation by June  ", extra: 1 }, true),
    { memoryKind: "goal", memoryText: "Vacation by June" },
  );
  assert.deepEqual(memoryFromBody({ memoryText: "x" }, false), { memoryText: "x" });
  assert.throws(() => memoryFromBody({ memoryKind: "goal" }, true), { status: 400 });
  assert.throws(() => memoryFromBody({ memoryKind: "guess", memoryText: "x" }, true), { status: 400 });
  assert.throws(() => memoryFromBody({ memoryKind: "fact", memoryText: "  " }, true), { status: 400 });
  assert.throws(() => memoryFromBody({ memoryKind: "fact", memoryText: "x".repeat(501) }, true), { status: 400 });
});

test("the prompt lists every note while they fit", () => {
  const notes = [note(3, "fact"), note(2, "goal"), note(1, "preference")];
  const { chosen, leftOut } = chooseNotes(notes);
  assert.deepEqual(chosen.map((n) => n.memoryID), [2, 1, 3]);
  assert.equal(leftOut, false);
  const section = memorySection(notes);
  assert.match(section, /\[2\] goal: note 2/);
  assert.doesNotMatch(section, /search_memory finds the rest/);
});

test("past the limits goals and preferences come first, then the newest", () => {
  // newest first, as listMemory gives them
  const notes = [
    ...Array.from({ length: MAX_NOTES }, (_, i) => note(100 - i, "fact")),
    note(5, "goal"),
    note(4, "preference"),
  ];
  const { chosen, leftOut } = chooseNotes(notes);
  assert.equal(chosen.length, MAX_NOTES);
  assert.deepEqual(chosen.slice(0, 2).map((n) => n.memoryID), [5, 4]);
  assert.equal(chosen[2].memoryID, 100);
  assert.equal(leftOut, true);
  assert.match(memorySection(notes), /search_memory finds the rest/);
});

test("the character limit cuts the list too", () => {
  const notes = [note(3, "fact", "a".repeat(300)), note(2, "fact", "b".repeat(300)), note(1, "fact", "c".repeat(300))];
  const { chosen, leftOut } = chooseNotes(notes, { maxChars: 700 });
  assert.deepEqual(chosen.map((n) => n.memoryID), [3, 2]);
  assert.equal(leftOut, true);
});

test("the system prompt has the notes only when memory is on", () => {
  assert.doesNotMatch(systemPrompt("2022-12-20", "ask", undefined), /remember|Memory/);
  const withMemory = systemPrompt("2022-12-20", "ask", [note(7, "preference", "keep answers short")]);
  assert.match(withMemory, /\[7\] preference: keep answers short/);
  assert.match(withMemory, /turned down/);
  assert.match(systemPrompt("2022-12-20", "ask", []), /no notes about this user yet/);
});

test("a long chat's prompt says older messages are left out, with the saved summary", () => {
  assert.doesNotMatch(systemPrompt("2022-12-20", "ask", undefined), /chat is long/);
  assert.match(systemPrompt("2022-12-20", "ask", undefined, { summary: null }), /chat is long/);
  assert.match(
    systemPrompt("2022-12-20", "ask", undefined, { summary: "Set up 3 accounts." }),
    /summary of the chat so far: Set up 3 accounts\./,
  );
});

test("a new summary is written from the previous one and the messages since", () => {
  assert.equal(summaryPrompt(null, "User: hi"), "Summarize the conversation below.\n\nUser: hi");
  const prompt = summaryPrompt("Set up 3 accounts.", "User: now the envelopes");
  assert.match(prompt, /summary so far:\nSet up 3 accounts\./);
  assert.match(prompt, /since then:\n\nUser: now the envelopes$/);
});

test("a conversation needs a summary when it has none or has grown by 6 messages", () => {
  assert.equal(needsSummary({ summary: null, summaryCount: 0 }, 2), true);
  assert.equal(needsSummary({ summary: "", summaryCount: 0 }, 2), true);
  assert.equal(needsSummary({ summary: "s", summaryCount: 4 }, 4 + MIN_NEW_MESSAGES - 1), false);
  assert.equal(needsSummary({ summary: "s", summaryCount: 4 }, 4 + MIN_NEW_MESSAGES), true);
});

test("the summary is made from the text of the messages only", () => {
  const messages = [
    { role: "user", parts: [{ type: "text", text: "Hello   there" }] },
    {
      role: "assistant",
      parts: [{ type: "tool-list_accounts", state: "output-available" }, { type: "text", text: "Hi." }],
    },
    { role: "assistant", parts: [{ type: "tool-list_vendors" }] },
  ];
  assert.equal(transcript(messages), "User: Hello there\nAssistant: Hi.");
});

test("memory tools change no budget data: no approval, but not read-only", () => {
  const memory = tools.filter((tool) => tool.approval === false);
  assert.deepEqual(memory.map((tool) => tool.name).sort(), ["forget", "remember", "update_memory"]);
  const asks = toolApprovalFor(tools, "ask");
  for (const tool of memory) {
    assert.equal(tool.readOnly, false, tool.name);
    assert.equal(asks[tool.name], undefined, tool.name);
    assert.equal(tool.input.shape.summary, undefined, tool.name);
  }
  assert.equal(asks.create_vendor, "user-approval");
});

test("memory tool inputs refuse a bad kind, a long text and a bad ID", () => {
  const input = (name) => tools.find((tool) => tool.name === name).input;
  assert.ok(input("remember").safeParse({ kind: "goal", text: "Save $500" }).success);
  assert.equal(input("remember").safeParse({ kind: "guess", text: "x" }).success, false);
  assert.equal(input("remember").safeParse({ kind: "fact", text: "x".repeat(501) }).success, false);
  assert.ok(input("update_memory").safeParse({ memoryID: 3, text: "new" }).success);
  assert.equal(input("update_memory").safeParse({ memoryID: 0 }).success, false);
  assert.equal(input("forget").safeParse({}).success, false);
});
