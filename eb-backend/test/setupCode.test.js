const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeSetupCode, setupCodeMatches, spentCode, closedByDeletion } = require("../utils/setupCode");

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

test("after the budget was deleted, registration waits for a new setup code", () => {
  const deleted = (code) => ({ budgetDeletedAt: new Date(), spentSetupCode: spentCode(code) });
  assert.equal(closedByDeletion(deleted("K7QM-3XPD-9TWA"), "K7QM-3XPD-9TWA"), true);
  assert.equal(closedByDeletion(deleted("K7QM-3XPD-9TWA"), "k7qm3xpd9twa"), true);
  assert.equal(closedByDeletion(deleted("K7QM-3XPD-9TWA"), undefined), true);
  assert.equal(closedByDeletion(deleted("K7QM-3XPD-9TWA"), "AAAA-BBBB-CCCC"), false);
});

test("a budget deleted without a setup code needs one to start again", () => {
  const settings = { budgetDeletedAt: new Date(), spentSetupCode: spentCode(undefined) };
  assert.equal(closedByDeletion(settings, undefined), true);
  assert.equal(closedByDeletion(settings, "K7QM-3XPD-9TWA"), false);
});

test("a budget nobody deleted isn't closed", () => {
  assert.equal(closedByDeletion({ budgetDeletedAt: null, spentSetupCode: null }, undefined), false);
});
