// The budget assistant's memory (table assistantMemory, migrations 014 and
// 026): short notes about the household's budget (memoryShared, every
// member's assistant gets them) or about how one user wants help (their own),
// and each user's switch for memory (user.userAssistantMemory). A user sees
// and changes the household's notes and their own; another user's personal
// note answers 404. These use querySql, not the table* helpers: no page shows
// the table live, so no SSE events are needed.
const ApiError = require("../../utils/ApiError");
const { querySql } = require("../db");
const { pickColumns, text, flag } = require("../../utils/pickColumns");
const { toBoolean } = require("../../utils/common");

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

const shared = (value, name) => (toBoolean(flag(value, name)) ? 1 : 0);

/**
 * A note from a request body or a tool's arguments (kind, text and whether
 * it is the household's; all three required for a new one).
 */
const memoryFromBody = (body, isNew) =>
  pickColumns(
    body,
    { memoryKind: kind, memoryText: noteText, memoryShared: shared },
    { required: isNew ? ["memoryKind", "memoryText", "memoryShared"] : [] },
  );

// The notes a user sees: the household's and their own
const VISIBLE = "(m.memoryShared = 1 OR m.userID = ?)";

// A note's columns for the user `?` (the first two placeholders): its author's
// name (`addedBy`, null for a removed user), whether it is theirs, and the
// conversation it came from only when it is theirs, since conversations are
// private
const NOTE_COLUMNS = `m.memoryID, m.memoryKind, m.memoryText, m.memoryShared,
  m.memoryCreated, m.memoryUpdated, u.userEmail AS addedBy,
  m.userID <=> ? AS mine,
  IF(m.userID <=> ?, m.memoryConversationID, NULL) AS memoryConversationID`;

const notesQuery = (where = "", limit = "") =>
  `SELECT ${NOTE_COLUMNS}
   FROM assistantMemory m LEFT JOIN user u ON u.userID = m.userID
   WHERE ${VISIBLE} ${where}
   ORDER BY m.memoryCreated DESC, m.memoryID DESC ${limit};`;

const toNote = (row) => ({ ...row, memoryShared: Boolean(row.memoryShared), mine: Boolean(row.mine) });

/** The notes the user sees, newest first. */
const listMemory = async (userID) =>
  (await querySql(notesQuery(), [userID, userID, userID])).map(toNote);

async function createMemory(userID, row, conversationID = null) {
  const result = await querySql(
    `INSERT INTO assistantMemory
      (userID, memoryShared, memoryKind, memoryText, memoryConversationID)
     VALUES (?, ?, ?, ?, ?);`,
    [userID, row.memoryShared, row.memoryKind, row.memoryText, conversationID],
  );
  return { memoryID: result.insertId };
}

/**
 * Changes a note's kind, text and/or sharing; 400 with nothing to set, 404
 * for a note the user doesn't see. A note made personal becomes the caller's:
 * otherwise another member's household note would go back to its author and
 * a removed user's to nobody.
 */
async function updateMemory(userID, memoryID, row) {
  if (Object.keys(row).length === 0) throw new ApiError(400, "Nothing to update.");
  const set = row.memoryShared === 0 ? { ...row, userID } : row;
  const columns = Object.keys(set);
  const result = await querySql(
    `UPDATE assistantMemory m
     SET ${columns.map((column) => `m.${column} = ?`).join(", ")},
       m.memoryUpdated = CURRENT_TIMESTAMP
     WHERE m.memoryID = ? AND ${VISIBLE};`,
    [...columns.map((column) => set[column]), memoryID, userID],
  );
  if (result.affectedRows === 0)
    throw new ApiError(404, "That note doesn't exist.");
  return { memoryID };
}

async function deleteMemory(userID, memoryID) {
  const result = await querySql(
    `DELETE m FROM assistantMemory m WHERE m.memoryID = ? AND ${VISIBLE};`,
    [memoryID, userID],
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
 * The notes the user sees, and the titles and summaries of their own saved
 * conversations, that hold any word of `query` (plain LIKE); the newest
 * first. No words gives the newest.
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
  const noteColumns = ["m.memoryText"];
  const conversationColumns = ["conversationTitle", "conversationSummary"];
  const notes = await querySql(
    notesQuery(where(noteColumns), `LIMIT ${SEARCH_LIMIT}`),
    [userID, userID, userID, ...params(noteColumns)],
  );
  const conversations = await querySql(
    `SELECT conversationID AS id, conversationTitle AS title,
       conversationSummary AS summary, conversationUpdated AS updated
     FROM assistantConversation
     WHERE userID = ? ${where(conversationColumns)}
     ORDER BY conversationUpdated DESC LIMIT ${SEARCH_LIMIT};`,
    [userID, ...params(conversationColumns)],
  );
  return { notes: notes.map(toNote), conversations };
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
