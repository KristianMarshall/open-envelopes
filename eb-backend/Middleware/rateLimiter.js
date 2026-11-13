const { rateLimit } = require("express-rate-limit");

// Requests per IP per window. RATE_LIMIT overrides the default (the e2e suite
// sends more than 5000 requests from one IP in 15 minutes).
const limit = Number(process.env.RATE_LIMIT) || 5000;

const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit,
  standardHeaders: "draft-7", // draft-6: `RateLimit-*` headers; draft-7: combined `RateLimit` header
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers.
});

module.exports = rateLimiter;
