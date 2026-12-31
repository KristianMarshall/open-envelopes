// What is kept of an error on the hosted households (docs/code/usage.md,
// "Errors"), with a fake db/db.js that records each query and a real Express
// app around errorHandler. The SQL itself runs in the e2e tests.
const { test, before, after, beforeEach, mock } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");

const calls = [];
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { querySql: async (_sql, values) => void calls.push(values) },
};

const ApiError = require("../utils/ApiError");
const { errorHandler } = require("../Middleware/errorHandler");
const { reportError } = require("../Services/errorReports.service");
const { crashFromBody } = require("../db/queries/AppError.queries");

const SECRET = "Rent for 12 Main Street";
const failures = {
  database: () => Object.assign(new Error(`Data too long: ${SECRET}`), { code: "ER_DATA_TOO_LONG" }),
  bug: () => new TypeError(SECRET),
  refused: () => new ApiError(400, SECRET),
  taken: () => Object.assign(new Error(SECRET), { code: "ER_DUP_ENTRY" }),
};

const req = { get: () => "2.57.45" };
let server;
let fail;

before(async () => {
  mock.method(console, "error", () => {});
  const app = express();
  const router = express.Router();
  router.patch("/thing/:id", (request) => {
    throw failures[request.params.id]();
  });
  app.use("/api", router);
  app.use(errorHandler);
  server = app.listen(0);
  fail = (name) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/thing/${name}?search=${SECRET}`, {
      method: "PATCH",
      headers: { "x-app-version": "2.57.45" },
    });
});
after(() => server.close());
beforeEach(() => {
  calls.length = 0;
  process.env.USAGE_ANALYTICS = "1";
});

test("a request the server couldn't do is counted by its route and the error's type", async () => {
  await fail("database");
  await fail("bug");
  const place = /^test\/errorReports\.test\.js:\d+:\d+( < test\/errorReports\.test\.js:\d+:\d+)*$/;
  for (const [index, type] of ["ER_DATA_TOO_LONG", "TypeError"].entries()) {
    const [kind, page, errorType, where, version] = calls[index];
    assert.deepEqual([kind, page, errorType, version], ["server", "PATCH /thing/:id", type, "2.57.45"]);
    assert.match(where, place);
  }
  assert.ok(!JSON.stringify(calls).includes("Main Street"));
});

test("what the user is told to correct isn't an error, and nothing is kept where usage isn't", async () => {
  await fail("refused");
  await fail("taken");
  delete process.env.USAGE_ANALYTICS;
  await fail("bug");
  assert.deepEqual(calls, []);
});

test("a failed reply is counted with the provider's status, never its message", () => {
  const refused = Object.assign(new Error(SECRET), { name: "AI_APICallError", statusCode: 429 });
  reportError("assistant", "Assistant", Object.assign(new Error(SECRET), { name: "AI_RetryError", lastError: refused }), req);
  // A code that isn't one could be text
  reportError("assistant", "Assistant", Object.assign(new Error(SECRET), { code: SECRET }), req);
  assert.deepEqual(calls.map((values) => values.slice(0, 3)), [
    ["assistant", "Assistant", "AI_APICallError 429"],
    ["assistant", "Assistant", "Unknown"],
  ]);
  assert.ok(!JSON.stringify(calls).includes("Main Street"));
});

test("a crash from the browser keeps only what looks like code", () => {
  const crash = { page: "Dashboard", type: "TypeError", place: "Dashboard-B1_x.js:2:310 < index-C4.js:9:8", version: "2.57.45" };
  assert.deepEqual(crashFromBody({ ...crash, message: SECRET }), crash);
  assert.deepEqual(crashFromBody({ page: "Dashboard", type: SECRET, place: SECRET, version: SECRET }), {
    page: "Dashboard",
    type: "Unknown",
    place: "",
    version: "",
  });
  assert.throws(() => crashFromBody({ ...crash, page: "/connect/abc" }), /page must be a page's name/);
  assert.throws(() => crashFromBody({ ...crash, type: 5 }), /type must be text/);
});
