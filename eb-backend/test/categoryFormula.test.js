// An envelope's budget formula (migration 020): what the API accepts. The
// server stores the text and never evaluates it.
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

const patch = (body) => categoryFromBody({ categoryID: 4, ...body }, false);

test("a formula is kept as typed, next to the budget it evaluated to", () => {
  const row = patch({ categoryBudget: 14.68, categoryBudgetFormula: "=12.99*1.13" });
  assert.deepEqual(row, {
    categoryID: 4,
    categoryBudget: 14.68,
    categoryBudgetFormula: "=12.99*1.13",
  });
});

test("null clears the formula, and a body that doesn't set the budget leaves it alone", () => {
  assert.equal(patch({ categoryBudgetFormula: null }).categoryBudgetFormula, null);
  const renamed = patch({ categoryName: "Phone", timeOpID: 2 });
  assert.equal("categoryBudgetFormula" in renamed, false);
});

test("a budget set without a formula clears the formula", () => {
  assert.deepEqual(patch({ categoryBudget: 5 }), {
    categoryID: 4,
    categoryBudget: 5,
    categoryBudgetFormula: null,
  });
  assert.equal(
    categoryFromBody({ categoryName: "Phone", catGroupID: 3, categoryBudget: 5 }, true).categoryBudgetFormula,
    null,
  );
  // a null budget is a budget set too
  assert.equal(patch({ categoryBudget: null }).categoryBudgetFormula, null);
});

test("a formula must start with = and be at most 500 characters", () => {
  assert.throws(() => patch({ categoryBudgetFormula: "12.99*1.13" }), refused(/must start with/));
  assert.throws(() => patch({ categoryBudgetFormula: "" }), refused(/must start with/));
  assert.throws(() => patch({ categoryBudgetFormula: 12 }), refused(/at most 500/));
  assert.throws(
    () => patch({ categoryBudgetFormula: "=" + "1".repeat(500) }),
    refused(/at most 500/),
  );
  assert.equal(
    patch({ categoryBudgetFormula: "=" + "1".repeat(499) }).categoryBudgetFormula.length,
    500,
  );
});

test("a new envelope can carry a formula too (an undo puts a deleted one back)", () => {
  const row = categoryFromBody(
    { categoryName: "Phone", catGroupID: 3, categoryBudget: 14.68, categoryBudgetFormula: "=12.99*1.13" },
    true,
  );
  assert.equal(row.categoryBudgetFormula, "=12.99*1.13");
});
