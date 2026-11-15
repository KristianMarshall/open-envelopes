// The budget assistant's memory (table assistantMemory, migration 014): short
// notes about how the user budgets, and the user's switch for memory
// (user.userAssistantMemory). Every query is scoped to a user. These use
// querySql, not the table* helpers: no page shows the table live, so no SSE
// events are needed.
const ApiError = require("../../utils/ApiError");
const { querySql } = require("../db");
const { pickColumns, text } = require("../../utils/pickColumns");

const KINDS = ["preference", "decision", "goal", "fact"];
const TEXT_MAX = 500;
const SEARCH_LIMIT = 20;

const kind = (value, name) => {
  if (!KINDS.includes(value))
    throw new ApiError(400, `${name} must be one of ${KINDS.join(", ")}.`);
  return value;
};

const noteText = (value, name) =>
  text(TEXT_MAX, { allowEmpty: false })(value, name).trim();

/** A note from a request body or a tool's arguments (kind and text). */
const memoryFromBody = (body, isNew) =>
  pickColumns(
    body,
    { memoryKind: kind, memoryText: noteText },
    { required: isNew ? ["memoryKind", "memoryText"] : [] },
  );

const NOTE_COLUMNS = `memoryID, memoryKind, memoryText, memoryCreated,
  memoryUpdated, memoryConversationID`;

/** The user's notes, newest first. */
const listMemory = (userID) =>
  querySql(
    `SELECT ${NOTE_COLUMNS} FROM assistantMemory
     WHERE userID = ? ORDER BY memoryCreated DESC, memoryID DESC;`,
    [userID],
  );

async function createMemory(userID, row, conversationID = null) {
  const result = await querySql(
    `INSERT INTO assistantMemory
      (userID, memoryKind, memoryText, memoryConversationID)
     VALUES (?, ?, ?, ?);`,
    [userID, row.memoryKind, row.memoryText, conversationID],
  );
  return { memoryID: result.insertId };
}

/** Changes a note's kind and/or text; 400 with nothing to set, 404 for none. */
async function updateMemory(userID, memoryID, row) {
  const columns = Object.keys(row);
  if (columns.length === 0) throw new ApiError(400, "Nothing to update.");
  const result = await querySql(
    `UPDATE assistantMemory
     SET ${columns.map((column) => `${column} = ?`).join(", ")},
       memoryUpdated = CURRENT_TIMESTAMP
     WHERE userID = ? AND memoryID = ?;`,
    [...columns.map((column) => row[column]), userID, memoryID],
  );
  if (result.affectedRows === 0)
    throw new ApiError(404, "That note doesn't exist.");
  return { memoryID };
}

async function deleteMemory(userID, memoryID) {
  const result = await querySql(
    `DELETE FROM assistantMemory WHERE userID = ? AND memoryID = ?;`,
    [userID, memoryID],
  );
  if (result.affectedRows === 0)
    throw new ApiError(404, "That note doesn't exist.");
  return { memoryID };
}

/** Whether the user's memory is on (the default). */
async function getMemoryEnabled(userID) {
  const [user] = await querySql(
    `SELECT userAssistantMemory FROM user WHERE userID = ?;`,
    [userID],
  );
  return user ? Boolean(user.userAssistantMemory) : true;
}

async function setMemoryEnabled(userID, enabled) {
  if (typeof enabled !== "boolean")
    throw new ApiError(400, "enabled must be true or false.");
  await querySql(`UPDATE user SET userAssistantMemory = ? WHERE userID = ?;`, [
    enabled ? 1 : 0,
    userID,
  ]);
  return { enabled };
}

/** The words of a search (at most 5, 2+ characters) as LIKE patterns. */
const likePatterns = (query) =>
  String(query ?? "")
    .split(/\s+/)
    .filter((word) => word.length >= 2)
    .slice(0, 5)
    .map((word) => `%${word.replace(/[\\%_]/g, "\\$&")}%`);

/**
 * Notes, and saved conversations' titles and summaries, that hold any word of
 * `query` (plain LIKE); the newest first. No words gives the newest.
 */
async function searchMemory(userID, query) {
  const patterns = likePatterns(query);
  const where = (columns) =>
    patterns.length === 0
      ? ""
      : `AND (${patterns
          .flatMap(() => columns.map((column) => `${column} LIKE ?`))
          .join(" OR ")})`;
  const params = (columns) =>
    patterns.flatMap((pattern) => columns.map(() => pattern));
  const noteColumns = ["memoryText"];
  const conversationColumns = ["conversationTitle", "conversationSummary"];
  const notes = await querySql(
    `SELECT ${NOTE_COLUMNS} FROM assistantMemory
     WHERE userID = ? ${where(noteColumns)}
     ORDER BY memoryCreated DESC, memoryID DESC LIMIT ${SEARCH_LIMIT};`,
    [userID, ...params(noteColumns)],
  );
  const conversations = await querySql(
    `SELECT conversationID AS id, conversationTitle AS title,
       conversationSummary AS summary, conversationUpdated AS updated
     FROM assistantConversation
     WHERE userID = ? ${where(conversationColumns)}
     ORDER BY conversationUpdated DESC LIMIT ${SEARCH_LIMIT};`,
    [userID, ...params(conversationColumns)],
  );
  return { notes, conversations };
}

module.exports = {
  KINDS,
  memoryFromBody,
  listMemory,
  createMemory,
  updateMemory,
  deleteMemory,
  getMemoryEnabled,
  setMemoryEnabled,
  searchMemory,
};
