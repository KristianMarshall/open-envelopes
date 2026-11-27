const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSetupCode, setupCodeMatches } = require("../utils/setupCode");

test("a setup code ignores case, dashes and spaces", () => {
  assert.equal(normalizeSetupCode(" k7qm-3xpd 9twa "), "K7QM3XPD9TWA");
  assert.equal(setupCodeMatches("k7qm 3xpd-9twa", "K7QM-3XPD-9TWA"), true);
  assert.equal(setupCodeMatches("K7QM3XPD9TWA", "K7QM-3XPD-9TWA"), true);
});

test("a wrong, shorter or missing setup code doesn't match", () => {
  assert.equal(setupCodeMatches("K7QM-3XPD-9TWB", "K7QM-3XPD-9TWA"), false);
  assert.equal(setupCodeMatches("K7QM", "K7QM-3XPD-9TWA"), false);
  assert.equal(setupCodeMatches("", "K7QM-3XPD-9TWA"), false);
  assert.equal(setupCodeMatches(undefined, "K7QM-3XPD-9TWA"), false);
  assert.equal(setupCodeMatches(12, "K7QM-3XPD-9TWA"), false);
});
