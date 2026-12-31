// The OAuth 2.1 authorization server for the MCP endpoint: oidc-provider,
// mounted at /oauth, issuing short-lived ES256 JWT access tokens whose
// audience is the MCP URL. Sign-in and consent are the app's own SPA page
// (/connect/:uid) talking to Routes in oauthInteraction.js. Setup, reasons and
// the options that were needed: docs/features/assistant/plan.md and
// docs/features/assistant/oauth-spike.md.
const { default: Provider, errors } = require("oidc-provider");
const { MysqlAdapter } = require("./oauthAdapter");
const { userTable } = require("../db/queries");

const SCOPES = ["budget:read", "budget:write"];
const ACCESS_TOKEN_TTL = 600; // seconds
const DAY = 24 * 3600;

/**
 * @param {{ publicUrl: string, privateJwk: object }} options publicUrl is the
 *   origin clients reach the app on (no trailing slash)
 */
const createProvider = ({ publicUrl, privateJwk }) => {
  const issuer = `${publicUrl}/oauth`;
  const mcpUrl = `${publicUrl}/mcp`;
  // From the grant, since a token of a read-only app still lists the
  // budget:write it asked for; the grant holds that the user refused it
  const canWrite = (grant) =>
    grant.getResourceScope(mcpUrl).split(" ").includes("budget:write");

  const provider = new Provider(issuer, {
    adapter: MysqlAdapter,
    // Agents are public clients: PKCE is mandatory and there are no secrets
    pkce: { required: () => true },
    scopes: ["openid", "offline_access", ...SCOPES],
    // MCP clients rarely ask for offline_access, so every client allowed the
    // refresh_token grant gets a refresh token (they rotate on use)
    issueRefreshToken: async (_ctx, client) =>
      client.grantTypeAllowed("refresh_token"),
    // An app that can only read stays connected when the provider's 7-day
    // sign-in ends (ttl.Session below, apart from the app's own 30 days), so
    // one that runs by itself needn't be signed in every week. An app that can
    // change the budget ends with it, unless it asked for offline_access.
    expiresWithSession: async (ctx, token) =>
      canWrite(ctx.oidc.grant) && !token.scopes.has("offline_access"),
    ttl: {
      AccessToken: ACCESS_TOKEN_TTL,
      AuthorizationCode: 60,
      RefreshToken: 30 * DAY, // from its last use: they rotate
      // The longest a connection lasts before the user must approve it again
      Grant: (_ctx, grant) => (canWrite(grant) ? 30 : 365) * DAY,
      Interaction: 600,
      Session: 7 * DAY,
    },
    // The only account is the signed-in user, identified by userID; a
    // removed user's refresh token then finds no account and is refused
    findAccount: async (_ctx, id) =>
      (await userTable.userExists(id))
        ? { accountId: id, claims: async () => ({ sub: id }) }
        : undefined,
    claims: { openid: ["sub"] },
    features: {
      devInteractions: { enabled: false },
      revocation: { enabled: true },
      // Dynamic registration: the fallback for clients without a metadata
      // document (rate limited in mount.js)
      registration: { enabled: true },
      // Client ID Metadata Documents (the spec's first choice); the draft is
      // experimental, so the library wants this acknowledgement
      clientIdMetadataDocument: { enabled: true, ack: "draft-03" },
      // The MCP URL is the only resource; its tokens are JWTs with
      // aud = that URL, which the MCP endpoint checks
      resourceIndicators: {
        enabled: true,
        getResourceServerInfo: async (_ctx, resource) => {
          if (resource !== mcpUrl) throw new errors.InvalidTarget();
          return {
            scope: SCOPES.join(" "),
            audience: mcpUrl,
            accessTokenFormat: "jwt",
            accessTokenTTL: ACCESS_TOKEN_TTL,
            jwt: { sign: { alg: "ES256" } },
          };
        },
        defaultResource: () => mcpUrl,
        useGrantedResource: () => true,
      },
    },
    // The consent page is an SPA route, which calls /api/oauth/interaction
    interactions: { url: (_ctx, interaction) => `/connect/${interaction.uid}` },
    cookies: {
      keys: [process.env.SESSION_SECRET],
      // The interaction cookie's path is the consent page's by default, but
      // the API calls that finish it are under /api/oauth
      short: { path: "/" },
    },
    jwks: { keys: [privateJwk] },
    // Our only key is ES256, so ID tokens must be ES256 too (default RS256)
    clientDefaults: {
      scope: ["openid", "offline_access", ...SCOPES].join(" "),
      id_token_signed_response_alg: "ES256",
    },
  });
  // Behind SWAG/nginx: take the protocol and host from X-Forwarded-*
  provider.proxy = true;

  return { provider, issuer, mcpUrl };
};

/** The RFC 8414 document the MCP SDK's metadata router serves for the issuer */
const authServerMetadata = (issuer) => ({
  issuer,
  authorization_endpoint: `${issuer}/auth`,
  token_endpoint: `${issuer}/token`,
  registration_endpoint: `${issuer}/reg`,
  revocation_endpoint: `${issuer}/token/revocation`,
  jwks_uri: `${issuer}/jwks`,
  scopes_supported: SCOPES,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  client_id_metadata_document_supported: true,
});

module.exports = { createProvider, authServerMetadata, SCOPES };
