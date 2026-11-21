const express = require("express");
const { validTabId } = require("../Middleware/eventSource");
const router = express.Router();
// const ApiError = require("../utils/ApiError");
// const { asyncHandler } = require("../Middleware");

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
    // So removing a user (or a reset of their passkeys) can close their streams
    userID: req.user.userID,
  });

  // If the client closes the connection, stop sending events
  req.on("close", () => {
    clearInterval(pingTimer);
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
 * the page's next request then gets a 401 and the sign-in dialog. (The page
 * doesn't reopen a stream by itself while signed out.)
 */
const closeUserStreams = (userID) => {
  clients
    .filter((client) => client.userID === Number(userID))
    .forEach((client) => client.res.end());
};

module.exports = { router, sendEvent, closeUserStreams };
