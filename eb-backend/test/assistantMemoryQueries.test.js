// The memory queries' scoping, with a fake db/db.js that records each query:
// a user sees and changes household notes and their own, a note made
// personal becomes the caller's, and another member's conversation ID isn't
// returned. The SQL itself runs in the e2e tests.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const calls = [];
let answer = [];
const fakeDb = {
  querySql: async (sql, values) => {
    calls.push({ sql: sql.replace(/\s+/g, " ").trim(), values });
    return answer;
  },
};
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };

const {
  memoryFromBody,
  listMemory,
  updateMemory,
  deleteMemory,
  searchMemory,
} = require("../db/queries/AssistantMemory.queries");

const VISIBLE = "(m.memoryShared = 1 OR m.userID = ?)";

beforeEach(() => {
  calls.length = 0;
  answer = { affectedRows: 1 };
});

test("making a note personal makes it the caller's", async () => {
  await updateMemory(7, 3, memoryFromBody({ memoryShared: false }, false));
  const [{ sql, values }] = calls;
  assert.match(sql, /SET m\.memoryShared = \?, m\.userID = \?, m\.memoryUpdated = CURRENT_TIMESTAMP/);
  assert.ok(sql.endsWith(`WHERE m.memoryID = ? AND ${VISIBLE};`), sql);
  assert.deepEqual(values, [0, 7, 3, 7]);
});

test("other edits, and sharing a note, keep its author", async () => {
  await updateMemory(7, 3, memoryFromBody({ memoryText: "x", memoryShared: true }, false));
  assert.doesNotMatch(calls[0].sql, /userID = \?,/);
  assert.deepEqual(calls[0].values, ["x", 1, 3, 7]);
  await updateMemory(7, 3, memoryFromBody({ memoryKind: "fact" }, false));
  assert.deepEqual(calls[1].values, ["fact", 3, 7]);
});

test("a note the user doesn't see answers 404, for an edit and a delete", async () => {
  answer = { affectedRows: 0 };
  await assert.rejects(updateMemory(7, 3, { memoryText: "x" }), { status: 404 });
  await assert.rejects(deleteMemory(7, 3), { status: 404 });
  assert.ok(calls[1].sql.endsWith(`WHERE m.memoryID = ? AND ${VISIBLE};`), calls[1].sql);
  assert.deepEqual(calls[1].values, [3, 7]);
});

test("the list is the visible notes, with the conversation only on the user's own", async () => {
  answer = [{ memoryID: 1, memoryShared: 1, mine: 0, addedBy: "sam", memoryConversationID: null }];
  const notes = await listMemory(7);
  assert.deepEqual(notes, [
    { memoryID: 1, memoryShared: true, mine: false, addedBy: "sam", memoryConversationID: null },
  ]);
  const [{ sql, values }] = calls;
  assert.match(sql, /m\.userID <=> \? AS mine/);
  assert.match(sql, /IF\(m\.userID <=> \?, m\.memoryConversationID, NULL\) AS memoryConversationID/);
  assert.match(sql, /LEFT JOIN user u ON u\.userID = m\.userID/);
  assert.match(sql, new RegExp(`WHERE ${VISIBLE.replace(/[()?.]/g, "\\$&")}`));
  assert.deepEqual(values, [7, 7, 7]);
});

test("a search finds visible notes but only the user's own conversations", async () => {
  answer = [];
  await searchMemory(7, "coffee");
  const [notes, conversations] = calls;
  assert.match(notes.sql, /IF\(m\.userID <=> \?, m\.memoryConversationID, NULL\)/);
  assert.match(notes.sql, /AND \(m\.memoryText LIKE \?\)/);
  assert.deepEqual(notes.values, [7, 7, 7, "%coffee%"]);
  assert.match(conversations.sql, /FROM assistantConversation WHERE userID = \? AND/);
  assert.deepEqual(conversations.values, [7, "%coffee%", "%coffee%"]);
});
