// map of valid api keys, typically mapped to
// account info with some sort of database like redis.
// api keys do _not_ serve as authentication, merely to
// track API usage or help prevent malicious behavior etc.

const ApiError = require("../utils/ApiError");

var apiKeys = ["foo", "bar", "baz"];

function apiKeyRestriction(req, res, next) {
  var key = req.headers["x-api-key"];

  // key isn't present
  if (!key) return next(new ApiError(400, "api key required"));

  // key is invalid
  if (apiKeys.indexOf(key) === -1)
    return next(new ApiError(401, "invalid api key"));

  // all good, store req.key for route access
  req.key = key;
  next();
}

module.exports = apiKeyRestriction;
