const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const { CODE_MS, createCode, takeCode } = require("../Services/appSignIn.service");

const session = { userID: 1, passkeyID: 2, device: { id: "a", until: null } };
const newSecret = () => crypto.randomBytes(32).toString("base64url");
const challengeOf = (verifier) => crypto.createHash("sha256").update(verifier).digest("base64url");

test("a code gives its session once, to the app with the secret", () => {
  const verifier = newSecret();
  const code = createCode(challengeOf(verifier), session);
  assert.deepEqual(takeCode(code, verifier), session);
  assert.throws(() => takeCode(code, verifier), { status: 400 });
});

test("a wrong secret is refused and uses the code up", () => {
  const verifier = newSecret();
  const code = createCode(challengeOf(verifier), session);
  assert.throws(() => takeCode(code, newSecret()), { status: 400 });
  assert.throws(() => takeCode(code, verifier), { status: 400 });
});

test("a code expires", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const verifier = newSecret();
  const code = createCode(challengeOf(verifier), session);
  t.mock.timers.tick(CODE_MS);
  assert.throws(() => takeCode(code, verifier), { status: 400 });
});

test("malformed values are refused", () => {
  for (const value of [undefined, 42, "", "short", "a".repeat(42) + "!"]) {
    assert.throws(() => createCode(value, session), { status: 400 });
    assert.throws(() => takeCode(value, newSecret()), { status: 400 });
    assert.throws(() => takeCode(newSecret(), value), { status: 400 });
  }
});
