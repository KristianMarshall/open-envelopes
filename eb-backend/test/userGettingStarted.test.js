// What PATCH /api/user/getting-started accepts: the checklist's flags (opened
// by itself once, hidden, welcomed), each true or false, at least one.
const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const { gettingStartedFromBody } = require("../db/queries/User.queries");

const refused = (pattern) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  assert.match(error.message, pattern);
  return true;
};

test("keeps the flags and drops the rest", () => {
  assert.deepEqual(
    gettingStartedFromBody({ userGettingStartedOpened: true, userGettingStartedHidden: false, userEmail: "x" }),
    { userGettingStartedOpened: true, userGettingStartedHidden: false }
  );
  assert.deepEqual(gettingStartedFromBody({ userWelcomed: true, userGettingStartedHidden: true }), {
    userWelcomed: true,
    userGettingStartedHidden: true,
  });
  assert.deepEqual(gettingStartedFromBody({ userGettingStartedHidden: true }), { userGettingStartedHidden: true });
});

test("refuses a flag that isn't true or false, and a body with neither", () => {
  assert.throws(() => gettingStartedFromBody({ userGettingStartedHidden: "yes" }), refused(/must be true or false/));
  assert.throws(() => gettingStartedFromBody({ userGettingStartedOpened: null }), refused(/must be true or false/));
  assert.throws(() => gettingStartedFromBody({ userWelcomed: "yes" }), refused(/must be true or false/));
  assert.throws(() => gettingStartedFromBody({}), refused(/Send userGettingStartedOpened, userGettingStartedHidden or userWelcomed/));
});
