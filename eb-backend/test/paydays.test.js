// The paydays Got Paid counts as passed (utils/paydays.js)
const test = require("node:test");
const assert = require("node:assert/strict");
const { paydaysBefore } = require("../utils/paydays");

const before = (payDate, timeOpLength, today) => paydaysBefore({ payDate, timeOpLength }, today);

test("nothing has passed while paydays aren't tracked", () => {
  assert.equal(before(null, 26, "2027-04-29"), 0);
});

test("bi-weekly: the paydays of the month before the current one", () => {
  // April 2027 has three: 1, 15 and 29
  assert.equal(before("2026-12-24", 26, "2027-04-01"), 0);
  assert.equal(before("2026-12-24", 26, "2027-04-14"), 0);
  assert.equal(before("2026-12-24", 26, "2027-04-15"), 1);
  assert.equal(before("2026-12-24", 26, "2027-04-30"), 2);
  assert.equal(before("2026-12-24", 26, "2027-05-13"), 0);
});

test("a day early is still the payday before", () => {
  assert.equal(before("2026-12-24", 26, "2027-01-20"), 0);
  assert.equal(before("2026-12-24", 26, "2027-01-05"), 0);
});

test("paydays from before tracking began weren't missed", () => {
  assert.equal(before("2027-04-15", 26, "2027-04-15"), 0);
  assert.equal(before("2027-04-15", 26, "2027-04-29"), 1);
  assert.equal(before("2027-04-29", 26, "2027-04-15"), 0);
});

test("weekly", () => {
  assert.equal(before("2026-12-24", 52, "2027-04-29"), 4);
  assert.equal(before("2026-12-24", 52, "2027-04-28"), 3);
});

test("semi-monthly: the 1st and 15th, or the 15th and the last day", () => {
  assert.equal(before("2027-01-01", 24, "2027-02-14"), 0);
  assert.equal(before("2027-01-01", 24, "2027-02-15"), 1);
  assert.equal(before("2026-12-31", 24, "2027-02-27"), 0);
  assert.equal(before("2026-12-31", 24, "2027-02-28"), 1);
});

test("monthly pay has none before it", () => {
  assert.equal(before("2026-12-24", 12, "2027-02-28"), 0);
  assert.equal(before("2026-12-24", null, "2027-02-28"), 0);
});
