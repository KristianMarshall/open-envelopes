const ApiError = require("../utils/ApiError");
const { reportError } = require("../Services/errorReports.service");

function asyncHandler(fn) {
  return function (req, res, next) {
    return Promise.resolve(fn(req, res, next)).catch(next);
  };
}

// middleware with an arity of 4 are considered
// error handling middleware. When you next(err)
// it will be passed through the defined middleware
// in order, but ONLY those with an arity of 4, ignoring
// regular middleware.
// Database errors a request can cause with valid-looking values, and what to
// tell the user instead of the driver's message
const databaseErrors = {
  ER_DUP_ENTRY: "That name or ID is already in use.",
  ER_NO_REFERENCED_ROW_2:
    "An envelope, account or other item this refers to doesn't exist.",
  ER_ROW_IS_REFERENCED_2: "This is still in use, so it can't be deleted.",
};

/**
 * The plain message for a database error a request can cause (a duplicate
 * name, a missing envelope), else undefined. The assistant's tools and MCP use
 * it too, so they say what the page would.
 */
const databaseErrorMessage = (err) => databaseErrors[err?.code];

function errorHandler(err, req, res, _next) {
  console.error(err);

  if (databaseErrorMessage(err)) {
    res.status(400).send({ error: databaseErrorMessage(err) });
    return;
  }

  // Express 5 throws on anything that isn't a valid integer status code
  const status = Number.isInteger(err?.status) ? err.status : 500;
  if (status >= 500) reportError("server", `${req.method} ${req.route?.path ?? ""}`.trim(), err, req);
  // Only our own messages and client errors (e.g. malformed JSON) go to the
  // browser; anything else could be a driver message with SQL in it
  const message =
    err instanceof ApiError || status < 500
      ? err.message
      : "Internal server error";
  res.status(status).send({ error: message, errorCode: err?.errorCode });
}

module.exports = { asyncHandler, errorHandler, databaseErrorMessage };
