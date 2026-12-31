const test = require("node:test");
const assert = require("node:assert/strict");
const { SignJWT, generateKeyPair, exportJWK } = require("jose");
const { z } = require("zod");
const { registerMcpTools, registerMcpPrompts, makeVerifier } = require("../Assistant/mcp");
const ApiError = require("../utils/ApiError");

const ISSUER = "https://budget.example.com/oauth";
const MCP_URL = "https://budget.example.com/mcp";

test("every tool is registered, with hints and a write scope challenge for changes", async () => {
  const registered = {};
  const server = {
    registerTool: (name, config, run) => (registered[name] = { config, run }),
  };
  const tools = [
    { name: "read", description: "r", input: z.object({}), readOnly: true, run: () => [1] },
    { name: "who", description: "u", input: z.object({}), readOnly: true, run: (_args, ctx) => ctx.userID },
    { name: "page", description: "p", input: z.object({}), readOnly: true, browser: true },
    { name: "chat", description: "c", input: z.object({}), chatOnly: true, run: () => 1 },
    { name: "write", description: "w", input: z.object({}), run: () => ({ ok: true }) },
    { name: "prices", description: "p", input: z.object({}), mcpScope: "budget:read", run: (_args, ctx) => ctx.readOnly },
    {
      name: "delete",
      description: "d",
      input: z.object({}),
      destructive: true,
      run: () => {
        throw new ApiError(400, "No such row");
      },
    },
  ];
  registerMcpTools(server, tools);

  // A browser tool needs the user's page, so an outside agent doesn't get it,
  // nor one that needs what such a tool returned
  assert.equal(registered.page, undefined);
  assert.equal(registered.chat, undefined);
  assert.deepEqual(registered.read.config.annotations, { readOnlyHint: true });
  assert.deepEqual(registered.write.config.annotations, {
    readOnlyHint: false,
    destructiveHint: false,
  });
  assert.equal(registered.delete.config.annotations.destructiveHint, true);

  // A token with only budget:read gets a challenge for the write scope
  const challenge = (name, scopes) =>
    registered[name].config.scopeChallenge?.({ authInfo: { scopes } });
  assert.deepEqual(challenge("write", ["budget:read"]), { scopes: ["budget:write"] });
  assert.equal(challenge("write", ["budget:read", "budget:write"]), undefined);
  // Reads need budget:read (a token for another scope gets nothing)
  assert.deepEqual(challenge("read", []), { scopes: ["budget:read"] });
  assert.equal(challenge("read", ["budget:read"]), undefined);
  // mcpScope overrides it: a change a read-only token may make, still not marked read-only
  assert.deepEqual(challenge("prices", []), { scopes: ["budget:read"] });
  assert.equal(challenge("prices", ["budget:read"]), undefined);
  assert.equal(registered.prices.config.annotations.readOnlyHint, false);
  // ctx.readOnly: the token has no budget:write
  const asToken = (scopes) => ({ http: { authInfo: { scopes, extra: { userID: "1" } } } });
  assert.equal((await registered.prices.run({}, asToken(["budget:read"]))).content[0].text, "true");
  assert.equal((await registered.prices.run({}, asToken(["budget:read", "budget:write"]))).content[0].text, "false");

  assert.deepEqual(await registered.read.run({}), {
    content: [{ type: "text", text: "[1]" }],
  });
  // The user is the token's subject, which the SDK passes as ctx.http.authInfo
  assert.deepEqual(await registered.who.run({}, { http: { authInfo: { extra: { userID: "7" } } } }), {
    content: [{ type: "text", text: "7" }],
  });
  // An ApiError's message goes back to the caller as the tool's error
  assert.deepEqual(await registered.delete.run({}), {
    isError: true,
    content: [{ type: "text", text: "No such row" }],
  });
});

test("the setup guide is an MCP prompt", async () => {
  const prompts = {};
  registerMcpPrompts({ registerPrompt: (name, config, run) => (prompts[name] = { config, run }) });
  const { messages } = await prompts["first-time-setup"].run();
  assert.equal(messages.length, 1);
  assert.equal(messages[0].role, "user");
  assert.match(messages[0].content.text, /^# First-time budget setup/);
});

test("the token verifier accepts our tokens for the MCP URL and refuses the rest", async () => {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const other = await generateKeyPair("ES256");
  const publicJwk = { ...(await exportJWK(publicKey)), alg: "ES256", use: "sig", kid: "k" };
  // User 1 exists, user 2 was removed
  const userExists = async (sub) => sub === "1";
  const { verifyAccessToken } = makeVerifier({ issuer: ISSUER, mcpUrl: MCP_URL, publicJwk, userExists });

  const sign = (claims = {}, { key = privateKey, issuer = ISSUER, audience = MCP_URL, expires = "10m", subject = "1" } = {}) =>
    new SignJWT({ scope: "budget:read", client_id: "c", ...claims })
      .setProtectedHeader({ alg: "ES256", kid: "k" })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(subject)
      .setExpirationTime(expires)
      .sign(key);

  const info = await verifyAccessToken(await sign());
  assert.deepEqual(info.scopes, ["budget:read"]);
  assert.equal(info.clientId, "c");
  assert.equal(info.resource.href, MCP_URL);

  // Another audience verifies as a token, but has no resource: the gate refuses it
  const elsewhere = await verifyAccessToken(await sign({}, { audience: "https://other/mcp" }));
  assert.equal(elsewhere.resource, undefined);

  for (const [what, token] of [
    ["another key", await sign({}, { key: other.privateKey })],
    ["another issuer", await sign({}, { issuer: "https://evil/oauth" })],
    ["expired", await sign({}, { expires: Math.floor(Date.now() / 1000) - 60 })],
    ["garbage", "not-a-token"],
    ["a removed user's", await sign({}, { subject: "2" })],
  ])
    await assert.rejects(verifyAccessToken(token), { name: "OAuthError" }, what);
});
