// What the API accepts for an envelope's group: every envelope has one, since
// the pages group their envelope pickers by it and an envelope without one
// sorts before Available to Budget.
const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const { categoryFromBody } = require("../db/queries/Category.queries");

const refused = (pattern) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  assert.match(error.message, pattern);
  return true;
};

test("a new envelope needs a group", () => {
  assert.throws(
    () => categoryFromBody({ categoryName: "Investment History" }, true),
    refused(/catGroupID is required/)
  );
  assert.equal(
    categoryFromBody({ categoryName: "Investment History", catGroupID: 6 }, true).catGroupID,
    6
  );
});

test("an update can move an envelope to another group but not clear it", () => {
  assert.equal(categoryFromBody({ categoryID: 45, catGroupID: 6 }, false).catGroupID, 6);
  assert.throws(
    () => categoryFromBody({ categoryID: 45, catGroupID: null }, false),
    refused(/catGroupID must be a positive integer/)
  );
  assert.equal("catGroupID" in categoryFromBody({ categoryID: 45, categoryName: "Old" }, false), false);
});
