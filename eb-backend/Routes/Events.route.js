const express = require("express");
const router = express.Router();
// const ApiError = require("../utils/ApiError");
// const { asyncHandler } = require("../Middleware");

let clients = [];

router.get("/events", (req, res) => {
  res.set({
    "Access-Control-Allow-Origin": "http://localhost:3000",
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
