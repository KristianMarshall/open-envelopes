// The MCP endpoint: stateless Streamable HTTP at /mcp behind a bearer-token
// gate (the MCP SDK's requireBearerAuth), serving the tool registry
// (Assistant/tools) to agents such as Claude Code. Tokens come from the
// OAuth server in oauth.js; what is verified here is the token itself and
// that its user still exists.
// The packages are ESM-only and load with require() (Node 22.12+).
const {
  createMcpHandler,
  McpServer,
  OAuthError,
  OAuthErrorCode,
  requireScopes,
} = require("@modelcontextprotocol/server");
const {
  requireBearerAuth,
  mcpAuthMetadataRouter,
  getOAuthProtectedResourceMetadataUrl,
  hostHeaderValidation,
} = require("@modelcontextprotocol/express");
const { toNodeHandler } = require("@modelcontextprotocol/node");
const { jwtVerify, createLocalJWKSet } = require("jose");
const { userTable } = require("../db/queries");
const { DateTime } = require("luxon");
const ApiError = require("../utils/ApiError");
const { databaseErrorMessage } = require("../Middleware/errorHandler");
const tools = require("./tools");
const { setupGuide } = require("./tools/guides");
const { SCOPES } = require("./oauth");

/**
 * Registers every tool of the registry on an McpServer. A read-only tool is
 * annotated `readOnlyHint` and needs `budget:read`; any other needs
 * `budget:write` (a token without the scope gets 403 insufficient_scope) and
 * is annotated `destructiveHint` when the tool says `destructive`. A tool's
 * `mcpScope` overrides the scope it needs (refresh_portfolio_prices: read).
 * ctx.readOnly says the token has no `budget:write`. `today` is the server's local date, since
 * an agent doesn't send one; a tool that takes dates takes them explicitly.
 * A write tool's `summary` argument (for the chat's approval card) stays in
 * its schema but is removed before run(), as in aiSdkTools.js.
 */
const registerMcpTools = (server, toolList) => {
  for (const tool of toolList) {
    // A browser tool needs the user's page, which an outside agent doesn't
    // have, and a chatOnly one what such a tool returned
    if (tool.browser || tool.chatOnly) continue;
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.input,
        annotations: tool.readOnly
          ? { readOnlyHint: true }
          : {
              readOnlyHint: false,
              destructiveHint: Boolean(tool.destructive),
            },
        scopeChallenge: requireScopes(
          tool.mcpScope ?? (tool.readOnly ? "budget:read" : "budget:write"),
        ),
      },
      async ({ summary: _summary, ...args }, mcpCtx) => {
        const authInfo = mcpCtx?.http?.authInfo;
        const ctx = {
          sourceID: "assistant",
          today: DateTime.now().toISODate(),
          // The SDK puts the verified token's info under ctx.http (v2)
          userID: Number(authInfo?.extra?.userID),
          readOnly: !authInfo?.scopes?.includes("budget:write"),
        };
        try {
          const result = await tool.run(args, ctx);
          return { content: [{ type: "text", text: JSON.stringify(result) }] };
        } catch (error) {
          // An ApiError's message is for the caller, and so is a database
          // error's plain message; anything else may hold SQL
          if (!(error instanceof ApiError)) console.error(error);
          const text =
            error instanceof ApiError
              ? error.message
              : (databaseErrorMessage(error) ?? "The tool failed.");
          return { isError: true, content: [{ type: "text", text }] };
        }
      },
    );
  }
};

/** The setup guide as a prompt, which Claude clients offer as a slash command */
const registerMcpPrompts = (server) => {
  server.registerPrompt(
    "first-time-setup",
    {
      title: "Set up my budget",
      description:
        "Set up the budget from bank statements: accounts, transactions, envelopes and pay.",
    },
    () => ({
      messages: [{ role: "user", content: { type: "text", text: setupGuide } }],
    }),
  );
};

/** A new McpServer per request (stateless) */
const buildServer = () => {
  const server = new McpServer({ name: "envelope-budget", version: "1.0.0" });
  registerMcpTools(server, tools);
  registerMcpPrompts(server);
  return server;
};

/**
 * The one function of ours the SDK's auth gate calls: token string -> AuthInfo,
 * or an OAuthError (a 401). A token not issued for this resource gets no
 * `resource`, which the gate's `expectedResource` refuses.
 */
const makeVerifier = ({ issuer, mcpUrl, publicJwk, userExists }) => {
  const keys = createLocalJWKSet({ keys: [publicJwk] });
  return {
    verifyAccessToken: async (token) => {
      try {
        const { payload } = await jwtVerify(token, keys, { issuer });
        // A token outlives a removed user by up to 10 minutes otherwise
        if (!(await userExists(payload.sub))) throw new Error("The user was removed");
        const audience = [payload.aud ?? []].flat().find((a) => a === mcpUrl);
        return {
          token,
          clientId: payload.client_id,
          scopes: String(payload.scope ?? "")
            .split(" ")
            .filter(Boolean),
          expiresAt: payload.exp,
          resource: audience ? new URL(audience) : undefined,
          extra: { userID: payload.sub },
        };
      } catch (error) {
        throw new OAuthError(OAuthErrorCode.InvalidToken, error.message);
      }
    },
  };
};

/**
 * Routes for the part of the app before the session middleware: /mcp (bearer
 * token only, never the session cookie) and the RFC 9728 and 8414 metadata
 * under /.well-known.
 */
const mountMcp = (router, { issuer, mcpUrl, publicJwk, oauthMetadata }) => {
  const resource = new URL(mcpUrl);
  const auth = requireBearerAuth({
    verifier: makeVerifier({ issuer, mcpUrl, publicJwk, userExists: userTable.userExists }),
    // No scope in the 401 challenge: the client then asks for every scope in
    // scopes_supported, so one consent covers reads and changes. (Claude's
    // clients don't come back for budget:write after a 403; they tell the
    // user to reconnect.) The client's own per-tool permissions decide
    // whether a change needs the user's OK. Each tool checks its scope.
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resource),
    expectedResource: resource,
  });
  const handler = toNodeHandler(createMcpHandler(buildServer));

  router.use(
    mcpAuthMetadataRouter({
      oauthMetadata,
      resourceServerUrl: resource,
      scopesSupported: SCOPES,
    }),
  );
  // The same document for clients that look for it at the issuer's path
  router.get("/.well-known/oauth-authorization-server/oauth", (_req, res) => {
    res.json(oauthMetadata);
  });
  router.all(
    "/mcp",
    hostHeaderValidation([resource.hostname]),
    auth,
    (req, res) => void handler(req, res, req.body),
  );
};

module.exports = { mountMcp, registerMcpTools, registerMcpPrompts, makeVerifier };
