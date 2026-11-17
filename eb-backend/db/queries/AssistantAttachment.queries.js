// Images attached to assistant chat messages (table assistantAttachment,
// migration 015): the bytes, the media type and the name. An upload has no
// conversation until a chat request that names it claims it. Every query is
// scoped to a user, so one user can't read another's images. These use
// querySql, not the table* helpers: no page shows the table, so no SSE events.
const ApiError = require("../../utils/ApiError");
const { querySql } = require("../db");

/** Keeps an upload; first deletes the user's unclaimed ones older than a day. Returns its ID. */
async function createAttachment(userID, { mediaType, name, data }) {
  await querySql(
    `DELETE FROM assistantAttachment
     WHERE userID = ? AND attachmentConversationID IS NULL
       AND attachmentCreated < DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 1 DAY);`,
    [userID],
  );
  const result = await querySql(
    `INSERT INTO assistantAttachment
      (userID, attachmentMediaType, attachmentName, attachmentData)
     VALUES (?, ?, ?, ?);`,
    [userID, mediaType, name, data],
  );
  return result.insertId;
}

/** One image with its bytes; 404 when the user has no such one. */
async function getAttachment(userID, id) {
  const [row] = await querySql(
    `SELECT attachmentID AS id, attachmentMediaType AS mediaType,
       attachmentName AS name, attachmentData AS data
     FROM assistantAttachment WHERE userID = ? AND attachmentID = ?;`,
    [userID, id],
  );
  if (!row) throw new ApiError(404, "That image doesn't exist.");
  return row;
}

/** The user's images among `ids`, with their bytes (an ID they don't have is left out). */
async function getAttachments(userID, ids) {
  if (ids.length === 0) return [];
  return querySql(
    `SELECT attachmentID AS id, attachmentMediaType AS mediaType,
       attachmentData AS data
     FROM assistantAttachment WHERE userID = ? AND attachmentID IN (?);`,
    [userID, ids],
  );
}

/** Ties the user's unclaimed images among `ids` to a conversation. */
async function claimAttachments(userID, conversationID, ids) {
  if (ids.length === 0) return;
  await querySql(
    `UPDATE assistantAttachment SET attachmentConversationID = ?
     WHERE userID = ? AND attachmentConversationID IS NULL
       AND attachmentID IN (?);`,
    [conversationID, userID, ids],
  );
}

module.exports = {
  createAttachment,
  getAttachment,
  getAttachments,
  claimAttachments,
};
