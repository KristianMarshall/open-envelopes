const test = require("node:test");
const assert = require("node:assert/strict");
const { approvalSecret, toolApprovalFor } = require("../Assistant/approval");
const tools = require("../Assistant/tools");

test("the approval secret comes from the session secret", () => {
  const secret = approvalSecret({ SESSION_SECRET: "one" });
  assert.equal(secret, approvalSecret({ SESSION_SECRET: "one" }));
  assert.notEqual(secret, approvalSecret({ SESSION_SECRET: "two" }));
  assert.notEqual(secret, "one");
});

test("only tools that change data ask, and not when the setting is allow", () => {
  const asks = toolApprovalFor(tools, "ask");
  for (const tool of tools)
    assert.equal(
      asks[tool.name],
      tool.readOnly || tool.approval === false ? undefined : "user-approval",
      tool.name,
    );
  assert.deepEqual(toolApprovalFor(tools, "allow"), {});
});
