const { test } = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  integer,
  nullable,
} = require("../utils/pickColumns");

// An ApiError with status 400 whose message matches
const refused = (pattern) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  assert.match(error.message, pattern);
  return true;
};

const columns = {
  rowID: id,
  day: date,
  amt: amount(8),
  otherID: nullable(id),
  memo: nullable(text(10)),
  done: flag,
};

test("keeps known columns, in the column map's order, and drops the rest", () => {
  const row = pickColumns(
    { done: 1, newRow: true, gridRowID: -3, amt: 12.5, rowID: 7, id: 9 },
    columns
  );
  assert.deepEqual(row, { rowID: 7, amt: 12.5, done: 1 });
  assert.deepEqual(Object.keys(row), ["rowID", "amt", "done"]);
});

test("leaves out missing and undefined keys", () => {
  assert.deepEqual(pickColumns({ rowID: 1, memo: undefined }, columns), {
    rowID: 1,
  });
});

test("required columns must be present", () => {
  assert.throws(
    () => pickColumns({ amt: 1 }, columns, { required: ["rowID"] }),
    refused(/rowID is required/)
  );
  assert.throws(
    () => pickColumns({ rowID: undefined }, columns, { required: ["rowID"] }),
    refused(/rowID is required/)
  );
});

test("the body must be an object", () => {
  for (const body of [undefined, null, "text", 5, [1, 2]])
    assert.throws(() => pickColumns(body, columns), refused(/Invalid request body/));
});

test("id takes positive integers and strings of digits", () => {
  assert.equal(id(5, "x"), 5);
  assert.equal(id("12", "x"), 12);
  for (const value of [0, -1, 1.5, "abc", "", null, true, NaN, {}])
    assert.throws(() => id(value, "x"), refused(/x must be a positive integer/));
});

test("date takes yyyy-MM-dd only", () => {
  assert.equal(date("2022-12-20", "day"), "2022-12-20");
  for (const value of [
    "2022-02-30",
    "2022-12-20T00:00:00.000Z",
    "20/12/2022",
    "",
    null,
    20221220,
  ])
    assert.throws(() => date(value, "day"), refused(/day must be a date/));
});

test("amount takes numbers and numeric strings that fit the column", () => {
  const check = amount(8);
  assert.equal(check(-12.34, "amt"), -12.34);
  assert.equal(check("12.5", "amt"), 12.5);
  assert.equal(check(0, "amt"), 0);
  assert.equal(check(999999.99, "amt"), 999999.99);
  for (const value of [NaN, Infinity, "abc", "", " ", null, true, {}])
    assert.throws(() => check(value, "amt"), refused(/amt must be a number/));
  for (const value of [1000000, -1000000])
    assert.throws(() => check(value, "amt"), refused(/amt is too large/));
  assert.equal(amount(12)(9999999999.99, "amt"), 9999999999.99);
});

test("flag takes true, false, 1 and 0, and returns them as given", () => {
  for (const value of [true, false, 1, 0]) assert.equal(flag(value, "f"), value);
  for (const value of ["true", "1", 2, null, {}])
    assert.throws(() => flag(value, "f"), refused(/f must be true or false/));
});

test("text checks the type and length, and emptiness when asked", () => {
  assert.equal(text(5)("abcde", "t"), "abcde");
  assert.equal(text(5)("", "t"), "");
  assert.throws(() => text(5)("abcdef", "t"), refused(/at most 5 characters/));
  assert.throws(() => text(5)(5, "t"), refused(/t must be text/));
  const name = text(5, { allowEmpty: false });
  assert.equal(name("a", "t"), "a");
  for (const value of ["", "   "])
    assert.throws(() => name(value, "t"), refused(/t can't be empty/));
});

test("integer checks the range", () => {
  const check = integer(0, 127);
  assert.equal(check(0, "n"), 0);
  assert.equal(check(127, "n"), 127);
  for (const value of [-1, 128, 1.5, "3", null])
    assert.throws(() => check(value, "n"), refused(/n must be a whole number/));
});

test("nullable lets null through and checks everything else", () => {
  const check = nullable(id);
  assert.equal(check(null, "x"), null);
  assert.equal(check(4, "x"), 4);
  assert.throws(() => check("", "x"), refused(/x must be a positive integer/));
  assert.deepEqual(pickColumns({ otherID: null, memo: null }, columns), {
    otherID: null,
    memo: null,
  });
});
