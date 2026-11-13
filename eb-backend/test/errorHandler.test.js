const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const { errorHandler, asyncHandler } = require("../Middleware/errorHandler");

// What errorHandler answered for an error: { status, body }
function answerTo(error) {
  const answer = {};
  const res = {
    status(code) {
      answer.status = code;
      return res;
    },
    send(body) {
      answer.body = body;
      return res;
    },
  };
  // The handler logs every error; keep the test output clean
  const log = mock.method(console, "error", () => {});
  try {
    errorHandler(error, {}, res, () => {});
  } finally {
    log.mock.restore();
  }
  return answer;
}

test("an ApiError answers with its status, message and error code", () => {
  assert.deepEqual(answerTo(new ApiError(400, "Invalid ID", 10)), {
    status: 400,
    body: { error: "Invalid ID", errorCode: 10 },
  });
  assert.deepEqual(answerTo(new ApiError(500, "Our own message")).body, {
    error: "Our own message",
    errorCode: undefined,
  });
});

test("other errors answer 500 without their message", () => {
  const driverError = Object.assign(
    new Error("Unknown column 'newRow' in 'field list'"),
    { code: "ER_BAD_FIELD_ERROR", sql: "INSERT INTO transaction ..." }
  );
  for (const error of [driverError, new TypeError("x is undefined")])
    assert.deepEqual(answerTo(error), {
      status: 500,
      body: { error: "Internal server error", errorCode: undefined },
    });
});

test("a client error from a library keeps its message", () => {
  // e.g. express.json() on malformed JSON
  const error = Object.assign(new SyntaxError("Unexpected token"), {
    status: 400,
  });
  assert.deepEqual(answerTo(error), {
    status: 400,
    body: { error: "Unexpected token", errorCode: undefined },
  });
});

test("an invalid status becomes 500", () => {
  const error = Object.assign(new Error("odd"), { status: "nope" });
  assert.equal(answerTo(error).status, 500);
});

test("duplicate and foreign key errors answer 400 with a plain message", () => {
  for (const code of [
    "ER_DUP_ENTRY",
    "ER_NO_REFERENCED_ROW_2",
    "ER_ROW_IS_REFERENCED_2",
  ]) {
    const answer = answerTo(
      Object.assign(new Error("Duplicate entry 'Shop' for key 'vendorName'"), {
        code,
      })
    );
    assert.equal(answer.status, 400);
    assert.doesNotMatch(answer.body.error, /Duplicate entry|vendorName/);
    assert.ok(answer.body.error.length > 0);
  }
});

test("asyncHandler passes a rejection to next", async () => {
  const error = new ApiError(400, "nope");
  const next = mock.fn();
  await asyncHandler(async () => {
    throw error;
  })({}, {}, next);
  assert.deepEqual(next.mock.calls[0].arguments, [error]);
});
