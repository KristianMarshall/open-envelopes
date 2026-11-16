// The MCP endpoint: stateless Streamable HTTP at /mcp behind a bearer-token
// gate (the MCP SDK's requireBearerAuth), serving the tool registry
// (Assistant/tools) to agents such as Claude Code. Tokens come from the
// OAuth server in oauth.js; the one thing verified here is the token itself.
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
const { DateTime } = require("luxon");
const ApiError = require("../utils/ApiError");
const tools = require("./tools");

/**
 * Registers every tool of the registry on an McpServer. A read-only tool is
 * annotated `readOnlyHint`; any other asks for the `budget:write` scope with a
 * scope challenge (a token without it gets 403 insufficient_scope, which makes
 * the client ask the user again for the larger scope) and `destructiveHint`
 * when the tool says `destructive`. `today` is the server's local date, since
 * an agent doesn't send one; a tool that takes dates takes them explicitly.
 * A write tool's `summary` argument (for the chat's approval card) stays in
 * its schema but is removed before run(), as in aiSdkTools.js.
 */
const registerMcpTools = (server, toolList) => {
  for (const tool of toolList) {
    // A browser tool needs the user's page, which an outside agent doesn't have
    if (tool.browser) continue;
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
        ...(!tool.readOnly && { scopeChallenge: requireScopes("budget:write") }),
      },
      async ({ summary: _summary, ...args }, mcpCtx) => {
        const ctx = {
          sourceID: "assistant",
          today: DateTime.now().toISODate(),
          // The SDK puts the verified token's info under ctx.http (v2)
          userID: Number(mcpCtx?.http?.authInfo?.extra?.userID),
        };
        try {
          const result = await tool.run(args, ctx);
          return { content: [{ type: "text", text: JSON.stringify(result) }] };
        } catch (error) {
          // An ApiError's message is for the caller; anything else may hold SQL
          if (!(error instanceof ApiError)) console.error(error);
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof ApiError ? error.message : "The tool failed.",
              },
            ],
          };
        }
      },
    );
  }
};

/** A new McpServer per request (stateless) */
const buildServer = () => {
  const server = new McpServer({ name: "envelope-budget", version: "1.0.0" });
  registerMcpTools(server, tools);
  return server;
};

/**
 * The one function of ours the SDK's auth gate calls: token string -> AuthInfo,
 * or an OAuthError (a 401). A token not issued for this resource gets no
 * `resource`, which the gate's `expectedResource` refuses.
 */
const makeVerifier = ({ issuer, mcpUrl, publicJwk }) => {
  const keys = createLocalJWKSet({ keys: [publicJwk] });
  return {
    verifyAccessToken: async (token) => {
      try {
        const { payload } = await jwtVerify(token, keys, { issuer });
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
    verifier: makeVerifier({ issuer, mcpUrl, publicJwk }),
    requiredScopes: ["budget:read"],
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(resource),
    expectedResource: resource,
  });
  const handler = toNodeHandler(createMcpHandler(buildServer));

  router.use(
    mcpAuthMetadataRouter({ oauthMetadata, resourceServerUrl: resource }),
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

module.exports = { mountMcp, registerMcpTools, makeVerifier };
