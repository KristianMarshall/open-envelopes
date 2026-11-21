// The secret of an invite or reset link (Settings > Users): 32 random bytes
// as base64url (43 characters), shown once; only its SHA-256 is stored. A
// plain hash is enough for a random 256-bit secret (a slow hash is for
// guessable passwords), and lets the lookup be an indexed equality.
const crypto = require("crypto");
const ApiError = require("./ApiError");

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const INVITE_HOURS = 24;
const RESET_HOURS = 1;

const newLinkToken = () => crypto.randomBytes(32).toString("base64url");

const hashLinkToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

/** A token from a request: 400 unless it looks like one of ours */
function parseLinkToken(value) {
  if (typeof value !== "string" || !TOKEN_PATTERN.test(value))
    throw new ApiError(400, "This link is incomplete. Copy the whole link.");
  return value;
}

/**
 * Throws unless the link can be used: 404 when there is no such link, 410
 * when it was used or has expired (`used` and `expired` are worked out in SQL,
 * against the database's clock). The error codes let the page explain.
 * @param {{ used: number, expired: number } | undefined} link
 */
function assertLinkUsable(link) {
  if (!link) throw new ApiError(404, "This link isn't valid.", "linkInvalid");
  if (link.used) throw new ApiError(410, "This link was already used.", "linkUsed");
  if (link.expired) throw new ApiError(410, "This link has expired.", "linkExpired");
  return link;
}

module.exports = {
  INVITE_HOURS,
  RESET_HOURS,
  newLinkToken,
  hashLinkToken,
  parseLinkToken,
  assertLinkUsable,
};
