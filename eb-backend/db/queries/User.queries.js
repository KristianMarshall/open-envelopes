const ApiError = require("../../utils/ApiError");
const { querySql } = require("../db");

const approvalModes = ["ask", "allow"];

function getUser(id) {
  const query = `SELECT * FROM user WHERE userID = ?;`;
  return querySql(query, [id]);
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
  getAssistantApproval,
  setAssistantApproval,
};
