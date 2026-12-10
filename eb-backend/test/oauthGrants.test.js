// What Settings > Connected apps shows of a stored grant: the budget scopes
// it was given, less any the user turned down on the consent page (read only).
const test = require("node:test");
const assert = require("node:assert/strict");
const { grantScopes } = require("../Assistant/oauthRoutes");

const MCP_URL = "https://budget.example.com/mcp";

test("a grant's scopes are the granted budget scopes less the refused ones", () => {
  // Before read only existed: nothing refused
  assert.deepEqual(grantScopes({ resources: { [MCP_URL]: "budget:read budget:write" } }, MCP_URL), [
    "budget:read",
    "budget:write",
  ]);
  // Read only chosen: write refused
  const readOnly = {
    resources: { [MCP_URL]: "budget:read" },
    rejected: { resources: { [MCP_URL]: "budget:write" } },
  };
  assert.deepEqual(grantScopes(readOnly, MCP_URL), ["budget:read"]);
  // A refusal wins over a grant of the same scope, as in oidc-provider
  assert.deepEqual(
    grantScopes({ ...readOnly, resources: { [MCP_URL]: "budget:read budget:write offline_access" } }, MCP_URL),
    ["budget:read"],
  );
  // Another resource, or none
  assert.deepEqual(grantScopes(readOnly, "https://other/mcp"), []);
  assert.deepEqual(grantScopes({}, MCP_URL), []);
});
