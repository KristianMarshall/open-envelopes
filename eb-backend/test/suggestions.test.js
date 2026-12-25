// What the suggested transactions' requests accept (Suggestion.queries.js)
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  refusalFromBody,
  refusalToDelete,
  daysAheadFromBody,
} = require("../db/queries/Suggestion.queries");

const refusal = { suggestionKey: "v1:c3:a1:-", suggestionDate: "2027-01-05", suggestionName: "Bell" };

test("a refusal is for one date or, with null, for good", () => {
  assert.deepEqual(refusalFromBody({ ...refusal, other: 1 }), refusal);
  assert.equal(refusalFromBody({ ...refusal, suggestionDate: null }).suggestionDate, null);
  assert.throws(() => refusalFromBody({ ...refusal, suggestionDate: undefined }), /suggestionDate is required/);
  assert.throws(() => refusalFromBody({ ...refusal, suggestionDate: "soon" }), /must be a date/);
  assert.throws(() => refusalFromBody({ ...refusal, suggestionKey: "" }), /can't be empty/);
});

test("taking one back needs its key and date", () => {
  assert.deepEqual(refusalToDelete(refusal), { suggestionKey: "v1:c3:a1:-", suggestionDate: "2027-01-05" });
  assert.throws(() => refusalToDelete({ suggestionKey: "v1:c3:a1:-" }), /suggestionDate is required/);
});

test("how far ahead is off to a month", () => {
  assert.equal(daysAheadFromBody({ daysAhead: 0 }), 0);
  assert.equal(daysAheadFromBody({ daysAhead: 30 }), 30);
  for (const daysAhead of [undefined, -1, 32, 1.5, "14"])
    assert.throws(() => daysAheadFromBody({ daysAhead }));
});
