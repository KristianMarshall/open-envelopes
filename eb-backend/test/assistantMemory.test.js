// The assistant's memory without a database: the notes' checks, the prompt
// with its cap, its household and personal groups and the people in it, the
// memory tools' shape and approval flag, and the rule for when a conversation
// needs a new summary. The queries' scoping is in assistantMemoryQueries.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { memoryFromBody } = require("../db/queries/AssistantMemory.queries");
const { chooseNotes, memorySection, MAX_NOTES } = require("../Assistant/memoryPrompt");
const { systemPrompt } = require("../Assistant/systemPrompt");
const { needsSummary, transcript, summaryPrompt, MIN_NEW_MESSAGES } = require("../Assistant/summary");
const { toolApprovalFor } = require("../Assistant/approval");
const tools = require("../Assistant/tools");

const note = (memoryID, memoryKind, memoryText = `note ${memoryID}`, more = {}) => ({
  memoryID,
  memoryKind,
  memoryText,
  memoryShared: false,
  ...more,
});

const ONE = { speaker: "kim", members: ["kim"] };
const TWO = { speaker: "kim", members: ["kim", "sam"] };
const prompt = (more = {}) =>
  systemPrompt({ today: "2022-12-20", approval: "ask", household: ONE, ...more });

test("a note needs a known kind, text of at most 500 characters and whether it is shared", () => {
  assert.deepEqual(
    memoryFromBody(
      { memoryKind: "goal", memoryText: "  Vacation by June  ", memoryShared: true, extra: 1 },
      true,
    ),
    { memoryKind: "goal", memoryText: "Vacation by June", memoryShared: 1 },
  );
  assert.deepEqual(memoryFromBody({ memoryText: "x" }, false), { memoryText: "x" });
  assert.deepEqual(memoryFromBody({ memoryShared: false }, false), { memoryShared: 0 });
  assert.throws(() => memoryFromBody({ memoryKind: "goal", memoryText: "x" }, true), /memoryShared is required/);
  assert.throws(() => memoryFromBody({ memoryShared: "yes" }, false), /memoryShared must be true or false/);
  assert.throws(() => memoryFromBody({ memoryShared: null }, false), { status: 400 });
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
  const section = memorySection(notes, "kim");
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
  assert.match(memorySection(notes, "kim"), /search_memory finds the rest/);
});

test("the character limit cuts the list too", () => {
  const notes = [note(3, "fact", "a".repeat(300)), note(2, "fact", "b".repeat(300)), note(1, "fact", "c".repeat(300))];
  const { chosen, leftOut } = chooseNotes(notes, { maxChars: 700 });
  assert.deepEqual(chosen.map((n) => n.memoryID), [3, 2]);
  assert.equal(leftOut, true);
});

test("the limits count household and personal notes together", () => {
  const notes = [
    note(4, "fact", "a".repeat(300), { memoryShared: true, addedBy: "sam" }),
    note(3, "fact", "b".repeat(300)),
    note(2, "fact", "c".repeat(300), { memoryShared: true, addedBy: "kim" }),
  ];
  const section = memorySection(notes, "kim", { maxChars: 700 });
  assert.match(section, /\[4\] fact: a+ \(added by sam\)/);
  assert.match(section, /\[3\] fact: b+$/m);
  assert.doesNotMatch(section, /\[2\]/);
  assert.match(section, /search_memory finds the rest/);
});

test("the system prompt has the notes only when memory is on", () => {
  assert.doesNotMatch(prompt(), /remember|Memory/);
  const withMemory = prompt({ notes: [note(7, "preference", "keep answers short")] });
  assert.match(withMemory, /\[7\] preference: keep answers short/);
  assert.match(withMemory, /turned down/);
  assert.match(prompt({ notes: [] }), /You have no notes yet\./);
});

test("notes are in two groups: the household's, with who added each, and the speaker's own", () => {
  const section = prompt({
    household: TWO,
    notes: [
      note(9, "fact", "Groceries covers household supplies too", { memoryShared: true, addedBy: "sam" }),
      note(8, "fact", "The car insurance is due in March", { memoryShared: true, addedBy: null }),
      note(7, "preference", "keep answers short"),
    ],
  });
  assert.match(
    section,
    /Household notes \(every member's assistant sees these\):\n- \[9\] fact: Groceries covers household supplies too \(added by sam\)\n- \[8\] fact: The car insurance is due in March \(added by a removed user\)/,
  );
  assert.match(
    section,
    /Your notes about kim \(only kim's chats see these\):\n- \[7\] preference: keep answers short/,
  );
  // Where a note goes
  assert.match(section, /the household's \(shared true\) for anything about the budget itself/);
  assert.match(section, /Personal \(shared false\) for how this person likes help/);
  // Without household notes, no empty group
  assert.doesNotMatch(prompt({ notes: [note(7, "preference")] }), /Household notes/);
});

test("the prompt names the person talking, and the household when there are several", () => {
  assert.match(prompt(), /You're talking with kim\.\n/);
  assert.doesNotMatch(prompt(), /shared by/);
  assert.match(
    prompt({ household: TWO }),
    /You're talking with kim\. The budget is shared by kim, sam; each of them has their own chats with you\./,
  );
});

test("a long chat's prompt says older messages are left out, with the saved summary", () => {
  assert.doesNotMatch(prompt(), /chat is long/);
  assert.match(prompt({ earlier: { summary: null } }), /chat is long/);
  assert.match(
    prompt({ earlier: { summary: "Set up 3 accounts." } }),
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
  const question = {
    type: "tool-ask_question",
    state: "output-available",
    input: { question: "Which envelope?" },
    output: { answers: ["Rent"] },
  };
  assert.equal(
    transcript([{ role: "assistant", parts: [question] }]),
    "Assistant: Which envelope? (The user picked: Rent)",
  );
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
  assert.ok(input("remember").safeParse({ kind: "goal", text: "Save $500", shared: true }).success);
  assert.equal(input("remember").safeParse({ kind: "goal", text: "Save $500" }).success, false);
  assert.equal(input("remember").safeParse({ kind: "goal", text: "x", shared: "yes" }).success, false);
  assert.equal(input("remember").safeParse({ kind: "guess", text: "x", shared: false }).success, false);
  assert.equal(
    input("remember").safeParse({ kind: "fact", text: "x".repeat(501), shared: false }).success,
    false,
  );
  assert.ok(input("update_memory").safeParse({ memoryID: 3, text: "new" }).success);
  assert.ok(input("update_memory").safeParse({ memoryID: 3, shared: false }).success);
  assert.equal(input("update_memory").safeParse({ memoryID: 0 }).success, false);
  assert.equal(input("forget").safeParse({}).success, false);
});
