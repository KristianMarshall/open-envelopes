const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const routes = require("./Routes/index.js");
const ApiError = require("./utils/ApiError.js");

const app = express();
const port = process.env.PORT;

// Allow requests from all origins
app.use(cors());

// Use morgan to log requests in development environment only
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// here we validate the API key,
// by mounting this middleware to /api
// meaning only paths prefixed with "/api"
// will cause this middleware to be invoked

app.use("/api", function (req, res, next) {
  var key = req.headers["x-api-key"];

  // key isn't present
  if (!key) return next(new ApiError(400, "api key required"));

  // key is invalid
  if (apiKeys.indexOf(key) === -1)
    return next(new ApiError(401, "invalid api key"));

  // all good, store req.key for route access
  req.key = key;
  next();
});

// map of valid api keys, typically mapped to
// account info with some sort of database like redis.
// api keys do _not_ serve as authentication, merely to
// track API usage or help prevent malicious behavior etc.

var apiKeys = ["foo", "bar", "baz"];

// we now can assume the api key is valid,

// parse json request body
app.use(express.json());

for (const route in routes) {
  app.use("/api", routes[route]);
}

// middleware with an arity of 4 are considered
// error handling middleware. When you next(err)
// it will be passed through the defined middleware
// in order, but ONLY those with an arity of 4, ignoring
// regular middleware.
app.use(function (err, req, res, next) {
  console.error(err);
  res.status(err.status || 500);
  res.send({ error: err.message, errorCode: err.errorCode });
});

// 404 middleware. Since it's placed last
// it will be the last middleware called, if all others
// invoke next() and do not respond.
app.use(function (req, res) {
  res.status(404);
  res.send({ error: "Sorry, can't find that" });
});

app.listen(port, () => {
  console.log(`listening on port ${port}`);
});
