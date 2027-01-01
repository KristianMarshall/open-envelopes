const express = require("express");
const { endOfJustOnce } = require("../Middleware/justOnce");
const { validTabId } = require("../Middleware/eventSource");
const router = express.Router();

let clients = [];

// A proxy closes a stream that stays quiet (SWAG after 240 seconds), and the
// page clears its undo history when the stream reopens, so a comment line
// keeps it busy. The first one also gets the gzipped stream's first bytes
// out at once, so the page's `open` fires on connect.
const PING_MS = 30_000;
const ping = (res) => {
  res.write(": ping\n\n");
  res.flush();
};

router.get("/events", (req, res) => {
  const allowedOrigins = process.env.CORS_ORIGIN.split(",");
  const origin = req.headers.origin;
  if (allowedOrigins.includes(origin))
    res.setHeader("Access-Control-Allow-Origin", origin);

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();
  ping(res);
  const pingTimer = setInterval(() => ping(res), PING_MS);

  // Each tab sends its own ID; fall back to the session for clients without one
  clients.push({
    res,
    sourceID: validTabId(req.query.tabId) || req.sessionID,
    // So removing a user, a reset of their passkeys or removing the passkey a
    // session signed in with can close the streams of the ended sessions
    userID: req.user.userID,
    sessionID: req.sessionID,
  });

  // A stream opened "just this once" ends with its session
  const end = endOfJustOnce(req);
  const endTimer = end && setTimeout(() => res.end(), end - Date.now());

  // If the client closes the connection, stop sending events
  req.on("close", () => {
    clearInterval(pingTimer);
    clearTimeout(endTimer);
    clients = clients.filter((client) => client.res !== res);
  });
});

/**
 * @param event The `{ type, table, data }` to broadcast
 * @param triggeringSessionID Despite the name, the `req.eventSourceID` of the
 *   request that made the change (its tab ID, or its session ID); that one
 *   client is skipped so a change doesn't echo back into the tab that made it.
 */
const sendEvent = (event, triggeringSessionID) => {
  // The assistant's changes name their source ("assistant:<tab ID>"), so the
  // tab that asked can keep its undo steps; other sources stay private
  const payload = triggeringSessionID?.startsWith("assistant:")
    ? { ...event, source: triggeringSessionID }
    : event;
  clients.forEach((client) => {
    if (client.sourceID === triggeringSessionID) return;
    client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
    client.res.flush();
  });
};

/**
 * Ends the open streams of a user who was removed or signed out everywhere:
 * the browser reconnects, is refused, and the page opens the sign-in dialog.
 */
const closeUserStreams = (userID) => {
  clients
    .filter((client) => client.userID === Number(userID))
    .forEach((client) => client.res.end());
};

/** The same for the streams of some sessions (see endPasskeySessions) */
const closeSessionStreams = (sessionIDs) => {
  clients
    .filter((client) => sessionIDs.includes(client.sessionID))
    .forEach((client) => client.res.end());
};

module.exports = { router, sendEvent, closeUserStreams, closeSessionStreams };
