const { test } = require("node:test");
const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { LIMITS, limitFromBody } = require("../db/queries/LimitHit.queries");

// The backend's image is built without the frontend
const FRONTEND = path.join(__dirname, "../../eb-frontend/src/utils/limits.js");

test("the browser and the server know the same limits", { skip: !existsSync(FRONTEND) }, async () => {
  const frontend = await import(FRONTEND);
  assert.deepEqual(Object.values(frontend.LIMITS), LIMITS);
  for (const limit of LIMITS) assert.ok(limit.length <= 60, `"${limit}" fits the table`);
});

test("only one of the app's limits is taken", () => {
  assert.equal(limitFromBody({ limit: LIMITS[0], file: "x.pdf" }), LIMITS[0]);
  for (const limit of ["statement.pdf", "", null, 5]) assert.throws(() => limitFromBody({ limit }), /one of the app's limits/);
  assert.throws(() => limitFromBody({}), /limit is required/);
});
