// What Settings > Connected apps shows of a stored grant: the budget scopes
// it was given, less any the user turned down on the consent page (read only);
// and how long a connection lasts before it must be approved again.
const test = require("node:test");
const assert = require("node:assert/strict");
const { exportJWK, generateKeyPair } = require("jose");
const { createProvider } = require("../Assistant/oauth");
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

test("an app that can only read stays approved for a year, one that can write for 30 days", async () => {
  const { privateKey } = await generateKeyPair("ES256", { extractable: true });
  const { provider } = createProvider({
    publicUrl: "https://budget.example.com",
    privateJwk: { ...(await exportJWK(privateKey)), alg: "ES256", use: "sig" },
  });
  const days = (scope, refused) => {
    const grant = new provider.Grant({ accountId: "1", clientId: "app" });
    grant.addResourceScope(MCP_URL, scope);
    if (refused) grant.rejectResourceScope(MCP_URL, refused);
    return grant.expiration / (24 * 3600);
  };
  assert.equal(days("budget:read"), 365);
  assert.equal(days("budget:read", "budget:write"), 365);
  assert.equal(days("budget:read budget:write"), 30);
});
