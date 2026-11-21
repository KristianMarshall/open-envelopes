const test = require("node:test");
const assert = require("node:assert/strict");
const {
  INVITE_HOURS,
  RESET_HOURS,
  newLinkToken,
  hashLinkToken,
  parseLinkToken,
  assertLinkUsable,
} = require("../utils/linkToken");
const { inviteFromBody } = require("../db/queries/PasskeyLink.queries");

test("a link token is 43 base64url characters, new each time", () => {
  const token = newLinkToken();
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(newLinkToken(), token);
  assert.equal(parseLinkToken(token), token);
});

test("the stored hash is the token's SHA-256 in hex", () => {
  const token = newLinkToken();
  assert.match(hashLinkToken(token), /^[0-9a-f]{64}$/);
  assert.equal(hashLinkToken(token), hashLinkToken(token));
  assert.notEqual(hashLinkToken(token), hashLinkToken(newLinkToken()));
});

test("anything that isn't a whole token is refused before a lookup", () => {
  for (const value of [undefined, null, 42, "", "short", "x".repeat(44), "a".repeat(42) + "!"])
    assert.throws(() => parseLinkToken(value), { status: 400 }, String(value));
});

test("a link is usable only while it exists, is unused and hasn't expired", () => {
  const link = { linkID: 1, used: 0, expired: 0 };
  assert.equal(assertLinkUsable(link), link);
  assert.throws(() => assertLinkUsable(undefined), { status: 404, errorCode: "linkInvalid" });
  assert.throws(() => assertLinkUsable({ ...link, used: 1 }), { status: 410, errorCode: "linkUsed" });
  // A used link that also expired says it was used
  assert.throws(() => assertLinkUsable({ ...link, used: 1, expired: 1 }), { errorCode: "linkUsed" });
  assert.throws(() => assertLinkUsable({ ...link, expired: 1 }), { status: 410, errorCode: "linkExpired" });
});

test("invites last a day and reset links an hour", () => {
  assert.equal(INVITE_HOURS, 24);
  assert.equal(RESET_HOURS, 1);
});

test("an invite's body is a trimmed, required email or username", () => {
  assert.deepEqual(inviteFromBody({ userEmail: "  sam@example.com ", extra: 1 }), {
    userEmail: "sam@example.com",
  });
  for (const body of [{}, { userEmail: "   " }, { userEmail: 5 }, { userEmail: "x".repeat(256) }, null])
    assert.throws(() => inviteFromBody(body), { status: 400 }, JSON.stringify(body));
});
