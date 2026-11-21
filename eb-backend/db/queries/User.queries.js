const ApiError = require("../../utils/ApiError");
const { querySql } = require("../db");

const approvalModes = ["ask", "allow"];

function getUser(id) {
  const query = `SELECT * FROM user WHERE userID = ?;`;
  return querySql(query, [id]);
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
 * Registration (of the first account) is open only while no user exists.
 * `lock` (inside a transactionWrapper) holds the table until the commit.
 */
async function isRegistrationOpen(connection, { lock = false } = {}) {
  const rows = await querySql(
    `SELECT userID FROM user LIMIT 1${lock ? " FOR UPDATE" : ""};`,
    [],
    connection,
  );
  return rows.length === 0;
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
  isRegistrationOpen,
  insertUser,
  getAssistantApproval,
  setAssistantApproval,
};
