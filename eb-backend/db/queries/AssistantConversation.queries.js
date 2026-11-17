// The assistant's saved conversations (table assistantConversation, migration
// 013): one row per user and conversation ID, the messages as JSON text. Every
// query is scoped to a user, so one user can't read or change another's.
// The conversation's images are in assistantAttachment (AssistantAttachment.queries.js).
// These use querySql, not the table* helpers: no page shows the table, so no
// SSE events are needed.
const ApiError = require("../../utils/ApiError");
const { generateId } = require("ai");
const { querySql } = require("../db");
const { text } = require("../../utils/pickColumns");

const TITLE_MAX = 60;

/** The conversation ID the browser's chat sends: at most 64 of [A-Za-z0-9_-]. */
const conversationID = (value) => {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(value))
    throw new ApiError(400, "Invalid conversation ID.");
  return value;
};

/** A title the user typed: text, not empty, at most 100 characters. */
const conversationTitle = (value) =>
  text(100, { allowEmpty: false })(value, "title").trim();

/** A new conversation's title: its first question, on one line, shortened. */
const titleFromMessages = (messages) => {
  const first = messages.find((message) => message.role === "user");
  const question = (first?.parts ?? [])
    .map((part) => (part.type === "text" ? part.text : ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (question === "") return "New chat";
  return question.length > TITLE_MAX
    ? `${question.slice(0, TITLE_MAX - 1).trimEnd()}…`
    : question;
};

/** Saves the conversation's messages; a new one gets its title from them. */
async function saveConversation(userID, id, messages) {
  await querySql(
    `INSERT INTO assistantConversation
      (userID, conversationID, conversationTitle, conversationMessages)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      conversationMessages = VALUES(conversationMessages),
      conversationUpdated = CURRENT_TIMESTAMP;`,
    [userID, id, titleFromMessages(messages), JSON.stringify(messages)],
  );
}

/** The user's conversations without their messages, the latest first. */
async function listConversations(userID) {
  return querySql(
    `SELECT conversationID AS id, conversationTitle AS title,
       conversationUpdated AS updated
     FROM assistantConversation
     WHERE userID = ?
     ORDER BY conversationUpdated DESC, conversationID;`,
    [userID],
  );
}

/** One conversation with its messages; 404 when the user has no such one. */
async function getConversation(userID, id) {
  const [row] = await querySql(
    `SELECT conversationID AS id, conversationTitle AS title,
       conversationMessages
     FROM assistantConversation
     WHERE userID = ? AND conversationID = ?;`,
    [userID, id],
  );
  if (!row) throw new ApiError(404, "That conversation doesn't exist.");
  return {
    id: row.id,
    title: row.title,
    // Replies saved before the chat route set generateMessageId (v2.18.2)
    // have the ID "", which the panel drops; give them one
    messages: JSON.parse(row.conversationMessages).map((message) =>
      message.id ? message : { ...message, id: generateId() },
    ),
  };
}

async function renameConversation(userID, id, title) {
  const result = await querySql(
    `UPDATE assistantConversation SET conversationTitle = ?
     WHERE userID = ? AND conversationID = ?;`,
    [title, userID, id],
  );
  if (result.affectedRows === 0)
    throw new ApiError(404, "That conversation doesn't exist.");
}

async function deleteConversation(userID, id) {
  const result = await querySql(
    `DELETE FROM assistantConversation WHERE userID = ? AND conversationID = ?;`,
    [userID, id],
  );
  if (result.affectedRows === 0)
    throw new ApiError(404, "That conversation doesn't exist.");
  // The images its messages hold go with it
  await querySql(
    `DELETE FROM assistantAttachment WHERE userID = ? AND attachmentConversationID = ?;`,
    [userID, id],
  );
}

/** What the summary rule needs: the saved summary (or null) and the message count it covered. */
async function getSummaryState(userID, id) {
  const [row] = await querySql(
    `SELECT conversationSummary AS summary, conversationSummaryCount AS summaryCount
     FROM assistantConversation WHERE userID = ? AND conversationID = ?;`,
    [userID, id],
  );
  return row ?? { summary: null, summaryCount: 0 };
}

/** Stores a summary and the number of messages it covers. */
async function saveSummary(userID, id, summary, messageCount) {
  await querySql(
    `UPDATE assistantConversation
     SET conversationSummary = ?, conversationSummaryCount = ?
     WHERE userID = ? AND conversationID = ?;`,
    [summary, messageCount, userID, id],
  );
}

module.exports = {
  getSummaryState,
  saveSummary,
  conversationID,
  conversationTitle,
  titleFromMessages,
  saveConversation,
  listConversations,
  getConversation,
  renameConversation,
  deleteConversation,
};
