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

// The public sign-in, registration and link routes have their own, lower
// limit (AUTH_RATE_LIMIT per IP per 15 minutes; the e2e backend raises it):
// each options request makes a session row for an anonymous client.
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT) || 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

module.exports = { rateLimiter, authRateLimiter };
