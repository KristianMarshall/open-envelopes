const express = require("express");
const { validTabId } = require("../Middleware/eventSource");
const router = express.Router();
// const ApiError = require("../utils/ApiError");
// const { asyncHandler } = require("../Middleware");

let clients = [];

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

  // Each tab sends its own ID; fall back to the session for clients without one
  clients.push({
    res,
    sourceID: validTabId(req.query.tabId) || req.sessionID,
  });

  // If the client closes the connection, stop sending events
  req.on("close", () => {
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
  clients.forEach((client) => {
    if (client.sourceID === triggeringSessionID) return;
    client.res.write(`data: ${JSON.stringify(event)}\n\n`);
    client.res.flush();
  });
};

module.exports = { router, sendEvent };
