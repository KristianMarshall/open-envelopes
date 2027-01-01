const ApiError = require("../../utils/ApiError");
const { querySql, transactionWrapper } = require("../db");
const { pickColumns, nullable, flag } = require("../../utils/pickColumns");
const { spentCode, closedByDeletion } = require("../../utils/setupCode");
const { emptyBudget } = require("../emptyBudget");

const approvalModes = ["ask", "allow"];

// The accent swatches' names (eb-frontend/src/Theme/MainTheme.js: ACCENTS)
// (at most 7 characters: the column is VARCHAR(7), like a #rrggbb colour)
const ACCENT_NAMES = [
  "blue",
  "teal",
  "purple",
  "green",
  "orange",
  "pink",
  "indigo",
  "violet",
  "red",
  "cyan",
  "lime",
  "brown",
  "slate",
];
const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

const oneOf = (values) => (value, name) => {
  if (!values.includes(value))
    throw new ApiError(400, `${name} must be one of: ${values.join(", ")}.`);
  return value;
};

const accent = (value, name) => {
  if (typeof value !== "string" || !(ACCENT_NAMES.includes(value) || HEX_COLOUR.test(value)))
    throw new ApiError(400, `${name} must be a swatch's name or a colour as #rrggbb.`);
  return value;
};

// A user's colours; null puts one back to the default. Whether a custom
// accent is dark enough to read is the page's check: the app falls back to
// the default for one that isn't, so a bad one can't make it unreadable.
const THEME_COLUMNS = {
  userThemeAccent: nullable(accent),
  userThemePanels: nullable(oneOf(["neutral", "tinted"])),
  userThemeTopBar: nullable(oneOf(["grey", "accent"])),
};

/** The colour columns of a PATCH /api/user/theme body (at least one) */
function themeFromBody(body) {
  const row = pickColumns(body, THEME_COLUMNS);
  if (Object.keys(row).length === 0)
    throw new ApiError(400, "Send userThemeAccent, userThemePanels or userThemeTopBar.");
  return row;
}

/** Saves a user's colours (themeFromBody's row) and answers all three */
async function setUserTheme(userID, row) {
  await querySql("UPDATE user SET ? WHERE userID = ?;", [row, userID]);
  const [saved] = await querySql(
    "SELECT userThemeAccent, userThemePanels, userThemeTopBar FROM user WHERE userID = ?;",
    [userID],
  );
  return saved;
}

// The getting-started checklist's flags: it opened by itself once (before the
// welcome existed), "Hide this" hid it (Show it again in Settings brings it
// back), and the user has answered the welcome
const GETTING_STARTED_COLUMNS = {
  userGettingStartedOpened: flag,
  userGettingStartedHidden: flag,
  userWelcomed: flag,
};

/** The flag columns of a PATCH /api/user/getting-started body (at least one) */
function gettingStartedFromBody(body) {
  const row = pickColumns(body, GETTING_STARTED_COLUMNS);
  if (Object.keys(row).length === 0)
    throw new ApiError(400, "Send userGettingStartedOpened, userGettingStartedHidden or userWelcomed.");
  return row;
}

/** Saves a user's getting-started flags and answers all three, as booleans */
async function setGettingStarted(userID, row) {
  await querySql("UPDATE user SET ? WHERE userID = ?;", [row, userID]);
  const [saved] = await querySql(
    "SELECT userGettingStartedOpened, userGettingStartedHidden, userWelcomed FROM user WHERE userID = ?;",
    [userID],
  );
  return {
    userGettingStartedOpened: Boolean(saved.userGettingStartedOpened),
    userGettingStartedHidden: Boolean(saved.userGettingStartedHidden),
    userWelcomed: Boolean(saved.userWelcomed),
  };
}

function getUser(id, connection) {
  const query = `SELECT * FROM user WHERE userID = ?;`;
  return querySql(query, [id], connection);
}

/** The user with this email or username, or undefined */
async function findUserByEmail(userEmail, connection) {
  const [user] = await querySql(
    "SELECT userID, userEmail FROM user WHERE userEmail = ?;",
    [userEmail],
    connection,
  );
  return user;
}

/**
 * Registration (of the first account): "open" only while no user exists,
 * "deleted" while none does because the last one deleted the budget and
 * SETUP_CODE hasn't been changed since, else "closed".
 * `lock` (inside a transactionWrapper) holds the table until the commit.
 */
async function registrationState(connection, { lock = false } = {}) {
  const rows = await querySql(
    `SELECT userID FROM user LIMIT 1${lock ? " FOR UPDATE" : ""};`,
    [],
    connection,
  );
  if (rows.length > 0) return "closed";
  const [settings] = await querySql(
    "SELECT budgetDeletedAt, spentSetupCode FROM appSettings WHERE appSettingsID = 1;",
    [],
    connection,
  );
  return settings && closedByDeletion(settings, process.env.SETUP_CODE) ? "deleted" : "open";
}

/** The first account of a new budget: an earlier one's deletion no longer counts */
function clearBudgetDeleted(connection) {
  return querySql(
    "UPDATE appSettings SET budgetDeletedAt = NULL, spentSetupCode = NULL WHERE appSettingsID = 1;",
    [],
    connection,
  );
}

/** When the last person deleted the budget, or null (also once a new one started) */
async function getBudgetDeletedAt() {
  const [settings] = await querySql("SELECT budgetDeletedAt FROM appSettings WHERE appSettingsID = 1;");
  return settings?.budgetDeletedAt ?? null;
}

/** Whether a user with this ID exists (the MCP token checks) */
async function userExists(userID) {
  const rows = await querySql("SELECT userID FROM user WHERE userID = ?;", [Number(userID)]);
  return rows.length > 0;
}

/**
 * The household for Settings > Users: every user with their passkey count
 * and last sign-in, oldest first; `you` marks the signed-in one.
 */
async function listUsers(currentUserID) {
  const users = await querySql(
    `SELECT u.userID, u.userEmail, u.createdAt,
       COUNT(p.publicKeyCredentialID) AS passkeys,
       MAX(p.credentialLastUsed) AS lastSignIn,
       u.userID = ? AS you
     FROM user u LEFT JOIN publicKeyCredential p ON p.userID = u.userID
     GROUP BY u.userID, u.userEmail, u.createdAt
     ORDER BY u.createdAt, u.userID;`,
    [currentUserID],
  );
  return users.map((user) => ({ ...user, passkeys: Number(user.passkeys), you: Boolean(user.you) }));
}

/**
 * Removes another user. Every user row is locked first: two people removing
 * each other at the same moment must not both succeed, since a household with
 * no user reopens registration to anyone. Since the caller stays, the last
 * user can't be removed. The cascades remove their passkeys, links and
 * assistant data; their OAuth grants and tokens go too, and their personal
 * memory notes (their household notes stay, with no author). The caller ends
 * their sessions and event streams after the commit.
 */
async function removeUser(callerID, userID) {
  await transactionWrapper(async (connection) => {
    const users = await querySql("SELECT userID FROM user FOR UPDATE;", [], connection);
    const ids = users.map((user) => Number(user.userID));
    if (!ids.includes(Number(callerID))) throw new ApiError(401, "Unauthorized");
    if (Number(userID) === Number(callerID))
      throw new ApiError(400, "You can't remove yourself here. Use Delete my account, at the end of the page.");
    if (!ids.includes(Number(userID))) throw new ApiError(404, "User not found");
    await deleteOAuthRows(userID, connection);
    await querySql(
      "DELETE FROM assistantMemory WHERE userID = ? AND memoryShared = 0;",
      [userID],
      connection,
    );
    await querySql("DELETE FROM user WHERE userID = ?;", [userID], connection);
  });
}

/**
 * Deletes your own account. With others in the household only the account
 * goes, with everything kept under its name (household notes too, which
 * removeUser keeps); the last person takes the whole budget with them, and
 * registration stays closed (registrationState). `deleteBudget` is what the
 * person was told would happen: 400 when someone joined or left since. The
 * caller ends the sessions and event streams after the commit.
 */
async function deleteOwnAccount(userID, deleteBudget) {
  await transactionWrapper(async (connection) => {
    const users = await querySql("SELECT userID FROM user FOR UPDATE;", [], connection);
    if (!users.some((user) => Number(user.userID) === Number(userID)))
      throw new ApiError(401, "Unauthorized");
    if (deleteBudget !== (users.length === 1))
      throw new ApiError(400, "Someone joined or left your household just now. Nothing was deleted; check what would be and try again.");
    if (deleteBudget) {
      await emptyBudget(connection);
      await querySql(
        "UPDATE appSettings SET budgetDeletedAt = NOW(), spentSetupCode = ? WHERE appSettingsID = 1;",
        [spentCode(process.env.SETUP_CODE)],
        connection,
      );
      return;
    }
    await deleteOAuthRows(userID, connection);
    await querySql("DELETE FROM assistantMemory WHERE userID = ?;", [userID], connection);
    await querySql("DELETE FROM user WHERE userID = ?;", [userID], connection);
  });
}

/**
 * Deletes everything the MCP server's OAuth provider keeps for a user:
 * grants, refresh tokens, codes and its own sessions all carry the user's ID
 * as `accountId` (oauthStore, migration 010; the signing key carries none).
 */
function deleteOAuthRows(userID, connection) {
  return querySql(
    "DELETE FROM oauthStore WHERE JSON_UNQUOTE(JSON_EXTRACT(payload, '$.accountId')) = ?;",
    [String(userID)],
    connection,
  );
}

/** Signs a user out everywhere: deletes their rows in express-mysql-session's table */
function endSessions(userID) {
  return querySql(
    "DELETE FROM sessions WHERE JSON_EXTRACT(data, '$.passport.user.id') = ?;",
    [Number(userID)],
  );
}

/**
 * Signs out the sessions that signed in with a passkey (the session's
 * `passkeyID`), except `keepSessionID`; returns the IDs of those ended
 */
async function endPasskeySessions(passkeyID, keepSessionID) {
  const sessions = await querySql(
    "SELECT session_id FROM sessions WHERE JSON_EXTRACT(data, '$.passkeyID') = ? AND session_id <> ?;",
    [Number(passkeyID), keepSessionID],
  );
  const ids = sessions.map((session) => session.session_id);
  if (ids.length > 0) await querySql("DELETE FROM sessions WHERE session_id IN (?);", [ids]);
  return ids;
}

/**
 * The devices a user signed in with another device (the session's `device`,
 * Services/deviceSignIn.service.js) that have no passkey of their own, newest
 * first. A device can have two sessions: its browser's and the store app's.
 */
async function listDevices(userID, currentDeviceID) {
  const rows = await querySql(
    `SELECT data FROM sessions
     WHERE JSON_EXTRACT(data, '$.passport.user.id') = ? AND JSON_EXTRACT(data, '$.device.id') IS NOT NULL
       AND expires > ?;`,
    [Number(userID), Math.floor(Date.now() / 1000)],
  );
  const devices = new Map(rows.map((row) => JSON.parse(row.data).device).map((device) => [device.id, device]));
  return [...devices.values()]
    .filter((device) => !device.hasPasskey && !(device.until && device.until <= Date.now()))
    .sort((a, b) => b.signedIn - a.signedIn)
    .map(({ id, label, signedIn, until }) => ({
      deviceID: id,
      label,
      signedIn: new Date(signedIn).toISOString(),
      until: until && new Date(until).toISOString(),
      current: id === currentDeviceID,
    }));
}

/** Signs out one of the user's devices of listDevices; returns the IDs of the sessions ended */
async function endDeviceSessions(userID, deviceID) {
  const sessions = await querySql(
    `SELECT session_id FROM sessions
     WHERE JSON_EXTRACT(data, '$.passport.user.id') = ? AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.device.id')) = ?;`,
    [Number(userID), String(deviceID)],
  );
  const ids = sessions.map((session) => session.session_id);
  if (ids.length > 0) await querySql("DELETE FROM sessions WHERE session_id IN (?);", [ids]);
  return ids;
}

/** Adds a user and returns `{ userID, userEmail }` */
async function insertUser(userEmail, connection) {
  const result = await querySql(
    "INSERT INTO user (userEmail) VALUES (?);",
    [userEmail],
    connection,
  );
  return { userID: result.insertId, userEmail };
}

/** Whether the assistant asks before making changes: "ask" or "allow". */
async function getAssistantApproval(userID) {
  const [user] = await querySql(
    `SELECT userAssistantApproval FROM user WHERE userID = ?;`,
    [userID]
  );
  return user?.userAssistantApproval ?? "ask";
}

async function setAssistantApproval(userID, approval) {
  if (!approvalModes.includes(approval))
    throw new ApiError(400, "approval must be ask or allow.");
  await querySql(
    `UPDATE user SET userAssistantApproval = ? WHERE userID = ?;`,
    [approval, userID]
  );
  return { approval };
}

module.exports = {
  getUser,
  findUserByEmail,
  registrationState,
  clearBudgetDeleted,
  getBudgetDeletedAt,
  insertUser,
  userExists,
  listUsers,
  removeUser,
  deleteOwnAccount,
  deleteOAuthRows,
  endSessions,
  endPasskeySessions,
  listDevices,
  endDeviceSessions,
  getAssistantApproval,
  setAssistantApproval,
  themeFromBody,
  gettingStartedFromBody,
  setGettingStarted,
  setUserTheme,
};
