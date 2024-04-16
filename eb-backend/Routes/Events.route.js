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

  clients.push(res);

  // If the client closes the connection, stop sending events
  req.on("close", () => {
    clients = clients.filter((client) => client !== res);
  });
});

const sendEvent = (event) => {
  clients.forEach((client) => {
    console.log("Sending event to client");
    client.write(`data: ${JSON.stringify(event)}\n\n`);
    client.flush();
  });
};

module.exports = { router, sendEvent };
