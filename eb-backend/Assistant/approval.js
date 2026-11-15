// Approval of the assistant's changes. A tool that isn't readOnly makes the
// model's call wait for the user's Approve (AI SDK `toolApproval`); the user's
// setting "allow" skips that. The server signs every approval request with a
// secret derived from SESSION_SECRET (an HMAC with a fixed label, so no extra
// environment value), and the continuation after Approve only runs a call the
// server itself asked about: a client can't approve one by editing the chat.
const crypto = require("node:crypto");

const approvalSecret = (env = process.env) =>
  crypto
    .createHmac("sha256", env.SESSION_SECRET ?? "")
    .update("assistant-tool-approval")
    .digest("hex");

/**
 * The streamText `toolApproval` map: every tool that changes data asks, unless
 * the setting is "allow" or the tool says `approval: false` (memory notes).
 */
const toolApprovalFor = (tools, mode) =>
  mode === "allow"
    ? {}
    : Object.fromEntries(
        tools
          .filter((tool) => !tool.readOnly && tool.approval !== false)
          .map((tool) => [tool.name, "user-approval"]),
      );

module.exports = { approvalSecret, toolApprovalFor };
