// Wires the MCP server (mcp.js) and its OAuth server (oauth.js) into the app,
// when MCP_ENABLED is set; otherwise none of these routes exist.
//
// The pieces sit at three places in index.js, so it asks for three routers up
// front and `startMcp` fills them once the database is up (the signing key is
// read from it):
//   beforeSession  /mcp and /.well-known/*: bearer token only, no session
//   afterSession   /oauth/*: the provider, whose pages ride on the session
//   api            /api/oauth/*: consent and Connected apps JSON, behind the gate
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { createProvider, authServerMetadata } = require("./oauth");
const { deleteExpired } = require("./oauthAdapter");
const { loadSigningKey, publicJwk } = require("./oauthKey");
const { mountMcp } = require("./mcp");
const { oauthRoutes } = require("./oauthRoutes");

const EXPIRED_CLEANUP_MS = 15 * 60 * 1000;

// Anyone can register a client, so that has a tighter limit than the app's
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.OAUTH_REGISTRATION_LIMIT) || 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

const mcpEnabled = () => Boolean(process.env.MCP_ENABLED);

const createMcpRouters = () => ({
  beforeSession: express.Router(),
  afterSession: express.Router(),
  api: express.Router(),
});

const startMcp = async (routers) => {
  if (!mcpEnabled()) return;
  const publicUrl = process.env.PUBLIC_URL?.replace(/\/+$/, "");
  if (!publicUrl)
    throw new Error("MCP_ENABLED needs PUBLIC_URL (https://your-host)");

  const privateJwk = await loadSigningKey();
  const { provider, issuer, mcpUrl } = createProvider({ publicUrl, privateJwk });

  mountMcp(routers.beforeSession, {
    issuer,
    mcpUrl,
    publicJwk: publicJwk(privateJwk),
    oauthMetadata: authServerMetadata(issuer),
  });
  routers.afterSession.post("/oauth/reg", registrationLimiter);
  routers.afterSession.use("/oauth", provider.callback());
  routers.api.use(oauthRoutes({ provider, mcpUrl }));

  setInterval(
    () => deleteExpired().catch((error) => console.error(error)),
    EXPIRED_CLEANUP_MS,
  ).unref();
};

module.exports = { mcpEnabled, createMcpRouters, startMcp };
