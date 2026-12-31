const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const db = require("./db/db.js");

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const passport = require("passport");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const { connectionInfo } = require("./db/db.js");

const authRoute = require("./Routes/Auth.route.js");
const { router: healthRoute } = require("./Routes/Health.route.js");
const { router: restoreStatusRoute } = require("./Routes/RestoreStatus.route.js");
const { initRestore, restoreGate } = require("./Services/restore.service.js");
const { createMcpRouters, startMcp } = require("./Assistant/mount.js");
const { archiveDeletedBackups } = require("./Services/backups.service.js");
const { userTable } = require("./db/queries");
const { checkForUpdate } = require("./Services/updateCheck.service.js");
const { forgetDaily } = require("./Services/errorReports.service.js");

const routes = require("./Routes/index.js");
const compression = require("compression");
const {
  compressFilter,
  rateLimiter,
  errorHandler,
  eventSource,
  endJustOnce,
  notJustOnce,
} = require("./Middleware");
const { default: helmet } = require("helmet");

const app = express();
const port = process.env.PORT;
const corsOrigin = process.env.CORS_ORIGIN.split(",");
const jsonParser = express.json();
const assistantChatJsonParser = express.json({ limit: "5mb" });
const importJsonParser = express.json({ limit: "1mb" });

// The proxies in front of the backend whose X-Forwarded-* headers count: 1 is
// the frontend's nginx; 2 when another proxy forwards to it (Tailscale, SWAG),
// so req.ip is the visitor's address and the rate limits are per visitor. More
// than the real number would let a client fake its address.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS) || 1);

//Middleware
app.use(compression({ filter: compressFilter }));

app.use(cors({ origin: corsOrigin, credentials: true }));

app.use(helmet());
// Docker's health check: before the rate limiter and the session
app.use(healthRoute);
// While a backup is being restored, only its status answers (the database,
// sessions included, is being replaced; docs/features/device-backups.md)
app.use(restoreStatusRoute);
app.use(restoreGate);
app.use(rateLimiter);

// JSON only: form posts (urlencoded, multipart) are what another site can send
// without a CORS preflight, and the frontend never sends them
app.use((req, res, next) => {
  // Chat sends the whole conversation; defer its larger parser until after auth.
  // So does a CSV import (up to 500 transactions).
  if (
    req.method === "POST" &&
    ["/api/assistant/chat", "/api/transaction/import"].includes(req.path)
  )
    return next();
  jsonParser(req, res, next);
});

// Use morgan to log requests in development environment only
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// The MCP server (off unless MCP_ENABLED): /mcp and /.well-known take a bearer
// token only, so they come before the session; the routers are filled in by
// startServer. See Assistant/mount.js.
const mcp = createMcpRouters();
app.use(mcp.beforeSession);

// Passport / session setup

const sessionStore = new MySQLStore({
  host: connectionInfo.host,
  port: connectionInfo.port,
  user: connectionInfo.user,
  password: connectionInfo.password,
  database: connectionInfo.database,
  clearExpired: true,
  checkExpirationInterval: 900000,
  // Created in startServer, once the database is guaranteed to exist
  createDatabaseTable: false,
});

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    // Every answer sends the cookie again with a fresh maxAge, so only 30 days
    // without a visit sign someone out. Connected apps have a sign-in of their
    // own (ttl.Session in Assistant/oauth.js), which this doesn't extend
    rolling: true,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 30, // 30 days
      // Not sent with other sites' requests, except a top-level navigation
      sameSite: "lax",
      // HTTPS only whenever the request came in over HTTPS (behind the proxy:
      // see "trust proxy"); plain http://localhost still works in development
      secure: "auto",
    },
  })
);

app.use(passport.authenticate("session"));
app.use(endJustOnce);

app.use(eventSource);

// /oauth/*, the MCP server's authorization server (uses the session)
app.use(mcp.afterSession);

app.use(authRoute);

app.use("/api", (req, res, next) => {
  req.isAuthenticated() ? next() : res.status(401).json("Unauthorized");
});

// we now can assume the user is authenticated

// What someone who signed in "just this once" can't do: anything that would
// outlast it, or lock the household out. Connecting an app already starts
// with its first GET
app.use("/api/oauth/interaction", notJustOnce);
app.use(
  ["/api/passkeys", "/api/users", "/api/oauth", "/api/user/delete", "/api/backups/restore", "/api/backups/passphrase"],
  (req, res, next) => (req.method === "GET" ? next() : notJustOnce(req, res, next)),
);

app.use("/api/assistant/chat", (req, res, next) => {
  if (req.method !== "POST") return next();
  assistantChatJsonParser(req, res, next);
});
app.use("/api/transaction/import", (req, res, next) => {
  if (req.method !== "POST") return next();
  importJsonParser(req, res, next);
});

app.use("/api", mcp.api);

// Add all of our routes
for (const route in routes) {
  app.use("/api", routes[route]);
}

app.use(errorHandler);

// 404 middleware
app.use(function (req, res) {
  res.status(404);
  res.send({ error: "Sorry, can't find that" });
});

async function startServer() {
  // A restore the backup container is still working on closes the API again
  await initRestore();
  await db.connectDatabase();
  await sessionStore.createDatabaseTable();
  await archiveDeletedBackups(await userTable.getBudgetDeletedAt());
  await startMcp(mcp);
  forgetDaily();
  // Not awaited: the server starts without waiting for GitHub
  checkForUpdate().catch(console.error);

  app.listen(port, () => {
    console.log(`listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start the server", error);
  process.exit(1);
});
