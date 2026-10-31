const express = require("express");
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

  clients.push({ res, sessionID: req.sessionID });

  // If the client closes the connection, stop sending events
  req.on("close", () => {
    clients = clients.filter((client) => client.res !== res);
  });
});

const sendEvent = (event, triggeringSessionID) => {
  clients.forEach((client) => {
    if (client.sessionID === triggeringSessionID) return;
    console.log("Sending event to client");
    client.res.write(`data: ${JSON.stringify(event)}\n\n`);
    client.res.flush();
  });
};

module.exports = { router, sendEvent };
