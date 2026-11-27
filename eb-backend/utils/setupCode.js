// The first account's setup code (SETUP_CODE in .env, made by scripts/setup.sh).
// While it is set, registering the first account needs it, so a stranger who
// finds a fresh install on a public address can't register before its owner.
// Auth.route.js checks it in the registration's options request.
const crypto = require("node:crypto");

/** Upper case, without dashes or spaces: "k7qm-3xpd 9twa" -> "K7QM3XPD9TWA" */
function normalizeSetupCode(code) {
  return String(code).replace(/[\s-]/g, "").toUpperCase();
}

/**
 * Whether the code a form sent matches the configured one, compared in
 * constant time (both are hashed first, so their lengths don't matter)
 * @param {unknown} sent
 * @param {string} expected
 */
function setupCodeMatches(sent, expected) {
  if (typeof sent !== "string") return false;
  const digest = (code) => crypto.createHash("sha256").update(normalizeSetupCode(code)).digest();
  return crypto.timingSafeEqual(digest(sent), digest(expected));
}

module.exports = { normalizeSetupCode, setupCodeMatches };
