const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DateTime } = require("luxon");
const ApiError = require("../utils/ApiError");
const {
  parseId,
  parseIdList,
  parseISODate,
  localToday,
  toBoolean,
} = require("../utils/common");

const refused = (message) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  if (message) assert.equal(error.message, message);
  return true;
};

test("parseId reads positive integers and strings of digits", () => {
  assert.equal(parseId(1), 1);
  assert.equal(parseId("42"), 42);
  assert.equal(parseId(" 42 "), 42);
  for (const value of [0, -5, 2.5, "1.5", "-1", "abc", "", null, undefined, true, [], {}])
    assert.throws(() => parseId(value, "Bad ID"), refused("Bad ID"));
  assert.throws(() => parseId(2 ** 60), refused());
});

test("parseIdList reads a non-empty list of distinct IDs", () => {
  assert.deepEqual(parseIdList([3, "4", 5]), [3, 4, 5]);
  for (const value of [undefined, null, 5, "1,2", [], [1, 1], [1, "x"], [0]])
    assert.throws(() => parseIdList(value, "Bad IDs"), refused("Bad IDs"));
  assert.throws(() => parseIdList([1, 2, 3], "Bad IDs", 2), refused("Bad IDs"));
  assert.deepEqual(parseIdList([1, 2], "Bad IDs", 2), [1, 2]);
});

test("parseISODate reads real yyyy-MM-dd dates only", () => {
  assert.equal(parseISODate("2022-12-20"), "2022-12-20");
  assert.equal(parseISODate("2024-02-29"), "2024-02-29");
  for (const value of [
    "2023-02-29",
    "2022-13-01",
    "2022-12-20T10:00:00Z",
    "2022-1-5",
    "",
    undefined,
    null,
    20221220,
  ])
    assert.throws(() => parseISODate(value, "Bad date"), refused("Bad date"));
});

test("toBoolean reads booleans and MySQL's 0 and 1", () => {
  assert.equal(toBoolean(true), true);
  assert.equal(toBoolean(1), true);
  assert.equal(toBoolean(false), false);
  assert.equal(toBoolean(0), false);
  for (const value of ["true", "0", 2, null, undefined, {}])
    assert.equal(toBoolean(value), undefined);
});

test("localToday takes a date within a day of the server's", () => {
  const day = (days) => DateTime.now().plus({ days }).toISODate();
  for (const date of [day(-1), day(0), day(1)])
    assert.equal(localToday(date), date);
  for (const value of [day(-3), day(3), "2022-02-30", "today", null, undefined])
    assert.throws(() => localToday(value), refused("Enter today's local date."));
});
