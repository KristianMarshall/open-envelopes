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
function errorHandler(err, _req, res, _next) {
  console.error(err);
  // Express 5 throws on anything that isn't a valid integer status code
  res.status(Number.isInteger(err?.status) ? err.status : 500);
  res.send({ error: err.message, errorCode: err?.errorCode });
}

module.exports = { asyncHandler, errorHandler };
