const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { encryptKey, decryptKey } = require("../Assistant/secrets");

const env = { ASSISTANT_SECRET_KEY: crypto.randomBytes(32).toString("base64") };

test("a key survives the round trip, with a new IV each time", () => {
  const first = encryptKey("sk-secret", env);
  const second = encryptKey("sk-secret", env);
  assert.equal(decryptKey(first, env), "sk-secret");
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.cipher, second.cipher);
  assert.ok(!first.cipher.includes("sk-secret"));
});

test("a different master key can't decrypt, and a changed value is refused", () => {
  const stored = encryptKey("sk-secret", env);
  const other = { ASSISTANT_SECRET_KEY: crypto.randomBytes(32).toString("base64") };
  assert.throws(() => decryptKey(stored, other), /enter it again/);
  const tampered = { ...stored, cipher: encryptKey("sk-other", env).cipher };
  assert.throws(() => decryptKey(tampered, env), /enter it again/);
});

test("without a master key a key can't be saved", () => {
  assert.throws(() => encryptKey("sk-secret", {}), { status: 400, message: /ASSISTANT_SECRET_KEY/ });
  assert.throws(() => encryptKey("k", { ASSISTANT_SECRET_KEY: "c2hvcnQ=" }), /32 bytes/);
});
