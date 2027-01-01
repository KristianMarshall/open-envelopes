// Handing a sign-in from the phone's browser to the store app's web view
// (store-app/). Passkeys don't work in the web view, so the app opens /app-sign-in
// in the browser with a challenge (the SHA-256 of a secret it keeps, PKCE);
// after the passkey the page gets a one-time code for that challenge, and the
// web view trades the code and the secret for its own session. A code alone,
// read by another app that claims the same link, is worth nothing.
//
// Codes live in memory: they last a minute, and a restart only means signing
// in again.
const crypto = require("crypto");
const ApiError = require("../utils/ApiError");
const { newLinkToken, hashLinkToken } = require("../utils/linkToken");

const CODE_MS = 60 * 1000;
// A SHA-256 in base64url, and the 32 random bytes the app makes, are both this
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const codes = new Map();

function secretFrom(value, name) {
  if (typeof value !== "string" || !SECRET_PATTERN.test(value))
    throw new ApiError(400, `Invalid ${name}`);
  return value;
}

function removeExpired() {
  for (const [hash, { expires }] of codes) if (expires <= Date.now()) codes.delete(hash);
}

/** A one-time code for the app that knows the challenge's secret; it gets the browser's sign-in */
function createCode(challenge, { userID, passkeyID, device }) {
  secretFrom(challenge, "challenge");
  removeExpired();
  const code = newLinkToken();
  codes.set(hashLinkToken(code), { challenge, userID, passkeyID, device, expires: Date.now() + CODE_MS });
  return code;
}

/** Uses up a code: `{ userID, passkeyID, device }`, or 400. A wrong secret uses it up too. */
function takeCode(code, verifier) {
  const hash = hashLinkToken(secretFrom(code, "code"));
  secretFrom(verifier, "verifier");
  removeExpired();
  const found = codes.get(hash);
  codes.delete(hash);
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  if (!found || found.challenge !== challenge)
    throw new ApiError(400, "This sign-in has expired. Try again from the app.");
  return { userID: found.userID, passkeyID: found.passkeyID, device: found.device };
}

module.exports = { CODE_MS, createCode, takeCode };
