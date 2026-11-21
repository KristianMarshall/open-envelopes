// Invite and reset links (table passkeyLink, migration 018): made in
// Settings > Users (Routes/Users.route.js), opened on the /link page
// (the link routes in Routes/Auth.route.js). Plain querySql, no SSE events.
// Times are compared in SQL with NOW(), the database's clock.
const ApiError = require("../../utils/ApiError");
const { pickColumns, text } = require("../../utils/pickColumns");
const {
  INVITE_HOURS,
  RESET_HOURS,
  newLinkToken,
  hashLinkToken,
} = require("../../utils/linkToken");
const { querySql } = require("../db");

/** The body of `POST /users/invites`: `{ userEmail }`, trimmed and required */
function inviteFromBody(body) {
  const { userEmail } = pickColumns(body, { userEmail: text(255) }, { required: ["userEmail"] });
  const trimmed = userEmail.trim();
  if (!trimmed) throw new ApiError(400, "userEmail can't be empty.");
  return { userEmail: trimmed };
}

/**
 * Makes a link and returns `{ linkID, token, expires }`; the token is never
 * stored. Tidies away links that ended more than 30 days ago first (a
 * recently used one still answers "already used").
 * @param {{ kind: "invite"|"reset", email?: string, userID?: number, createdBy: number }} link
 */
async function createLink({ kind, email = null, userID = null, createdBy }) {
  await querySql(
    "DELETE FROM passkeyLink WHERE linkExpires < NOW() - INTERVAL 30 DAY;",
  );
  const token = newLinkToken();
  const hours = kind === "invite" ? INVITE_HOURS : RESET_HOURS;
  const result = await querySql(
    `INSERT INTO passkeyLink
     (linkTokenHash, linkKind, linkEmail, linkUserID, linkCreatedBy, linkExpires)
     VALUES (?, ?, ?, ?, ?, NOW() + INTERVAL ? HOUR);`,
    [hashLinkToken(token), kind, email, userID, createdBy, hours],
  );
  const [{ linkExpires }] = await querySql(
    "SELECT linkExpires FROM passkeyLink WHERE linkID = ?;",
    [result.insertId],
  );
  return { linkID: result.insertId, token, expires: linkExpires };
}

/**
 * The link of a token, with the names it shows and `used` / `expired`
 * flags (see assertLinkUsable), or undefined
 */
async function findLink(token) {
  const [link] = await querySql(
    `SELECT l.linkID, l.linkKind AS kind, l.linkUserID AS userID,
       COALESCE(target.userEmail, l.linkEmail) AS email,
       creator.userEmail AS createdBy, l.linkExpires AS expires,
       l.linkUsed IS NOT NULL AS used, l.linkExpires <= NOW() AS expired
     FROM passkeyLink l
     JOIN user creator ON creator.userID = l.linkCreatedBy
     LEFT JOIN user target ON target.userID = l.linkUserID
     WHERE l.linkTokenHash = ?;`,
    [hashLinkToken(token)],
  );
  return link;
}

/**
 * Marks a link used, inside the transaction that acts on it. Only one call
 * can win: false when the link was used, expired or cancelled meanwhile.
 */
async function useLink(linkID, connection) {
  const result = await querySql(
    `UPDATE passkeyLink SET linkUsed = NOW()
     WHERE linkID = ? AND linkUsed IS NULL AND linkExpires > NOW();`,
    [linkID],
    connection,
  );
  return result.affectedRows === 1;
}

/** Links not used and not expired, newest first */
function listOpenLinks() {
  return querySql(
    `SELECT l.linkID, l.linkKind AS kind,
       COALESCE(target.userEmail, l.linkEmail) AS email,
       creator.userEmail AS createdBy, l.linkCreated AS created,
       l.linkExpires AS expires
     FROM passkeyLink l
     JOIN user creator ON creator.userID = l.linkCreatedBy
     LEFT JOIN user target ON target.userID = l.linkUserID
     WHERE l.linkUsed IS NULL AND l.linkExpires > NOW()
     ORDER BY l.linkCreated DESC, l.linkID DESC;`,
  );
}

/** Whether an open invite already names this email or username */
async function hasOpenInvite(email) {
  const rows = await querySql(
    `SELECT linkID FROM passkeyLink
     WHERE linkKind = 'invite' AND linkEmail = ?
       AND linkUsed IS NULL AND linkExpires > NOW();`,
    [email],
  );
  return rows.length > 0;
}

/** Deletes an open link; 404 when there is none (used ones can't be cancelled) */
async function cancelLink(linkID) {
  const result = await querySql(
    "DELETE FROM passkeyLink WHERE linkID = ? AND linkUsed IS NULL;",
    [linkID],
  );
  if (result.affectedRows === 0) throw new ApiError(404, "Link not found");
}

/** Deletes a user's open reset links (a new one replaces them) */
function cancelResetLinks(userID) {
  return querySql(
    "DELETE FROM passkeyLink WHERE linkKind = 'reset' AND linkUserID = ? AND linkUsed IS NULL;",
    [userID],
  );
}

module.exports = {
  inviteFromBody,
  createLink,
  findLink,
  useLink,
  listOpenLinks,
  hasOpenInvite,
  cancelLink,
  cancelResetLinks,
};
