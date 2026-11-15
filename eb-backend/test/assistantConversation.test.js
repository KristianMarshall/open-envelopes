const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const {
  conversationID,
  conversationTitle,
  titleFromMessages,
} = require("../db/queries/AssistantConversation.queries");

const user = (text) => ({ role: "user", parts: [{ type: "text", text }] });

test("a conversation ID is up to 64 characters of letters, digits, _ and -", () => {
  assert.equal(conversationID("3f2a-9B_x"), "3f2a-9B_x");
  assert.equal(conversationID("a".repeat(64)), "a".repeat(64));
  for (const bad of ["", "a".repeat(65), "a b", "../x", "a/b", 5, null, undefined]) {
    assert.throws(() => conversationID(bad), (error) => error instanceof ApiError && error.status === 400);
  }
});

test("a title is trimmed text, not empty, at most 100 characters", () => {
  assert.equal(conversationTitle("  Groceries  "), "Groceries");
  for (const bad of ["", "   ", "x".repeat(101), 3, undefined]) {
    assert.throws(() => conversationTitle(bad), (error) => error.status === 400);
  }
});

test("the title is the first question on one line", () => {
  const messages = [
    { role: "assistant", parts: [{ type: "text", text: "Hi" }] },
    user("  How much\n did I spend   on food? "),
    user("second"),
  ];
  assert.equal(titleFromMessages(messages), "How much did I spend on food?");
});

test("a long question is shortened to 60 characters with an ellipsis", () => {
  const title = titleFromMessages([user("word ".repeat(40))]);
  assert.equal(title.length, 60);
  assert.ok(title.endsWith("…"));
});

test("without a question the title says new chat", () => {
  assert.equal(titleFromMessages([]), "New chat");
  assert.equal(titleFromMessages([user("   ")]), "New chat");
});
