// The getting-started next steps' skipped list: the PATCH body's checks, the
// stored list's parsing and writing, and updateSkipped's add and remove. The
// database is a small fake in place of db/db.js (as in starterBudget.test.js).
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const state = {};
const reset = () => {
  state.stored = null;
  state.written = [];
};
const fakeDb = {
  querySql: async (sql) => {
    if (sql.includes("FOR UPDATE")) return [{ setupSkipped: state.stored }];
    throw new Error(`Unexpected query: ${sql}`);
  },
  tableUpdate: async (table, data, idColumn, source) => {
    state.stored = data.setupSkipped;
    state.written.push({ table, data, idColumn, source });
    return { affectedRows: 1 };
  },
  transactionWrapper: async (callback) => callback({}),
};
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: fakeDb,
};
const {
  parseSkipped,
  skippedText,
  setupSkippedFromBody,
  updateSkipped,
  hasEnoughBudgets,
} = require("../db/queries/SetupProgress.queries");

beforeEach(reset);

test("the body is a step and a boolean, or an empty list", () => {
  assert.deepEqual(setupSkippedFromBody({ step: "invite", skipped: true }), {
    step: "invite",
    skipped: true,
  });
  assert.deepEqual(setupSkippedFromBody({ step: "invite", skipped: false }), {
    step: "invite",
    skipped: false,
  });
  assert.deepEqual(setupSkippedFromBody({ step: "theme", skipped: true }), {
    step: "theme",
    skipped: true,
  });
  assert.deepEqual(setupSkippedFromBody({ skipped: [] }), { clear: true });
});

test("anything else is a 400", () => {
  const refused = (body, message) =>
    assert.throws(() => setupSkippedFromBody(body), { status: 400, message });
  refused({ step: "bogus", skipped: true }, "Unknown step.");
  refused({ step: "transactions", skipped: true }, "Unknown step.");
  refused({ step: "invite", skipped: "yes" }, "skipped must be true or false.");
  refused({ step: "invite" }, /step, skipped/);
  refused({ skipped: true }, /step, skipped/);
  refused({ skipped: ["invite"] }, /step, skipped/);
  refused({ skipped: [], step: "invite" }, /step, skipped/);
  refused({ step: "invite", skipped: true, extra: 1 }, /step, skipped/);
  refused({}, /step, skipped/);
  refused(undefined, /step, skipped/);
});

test("the stored list keeps the known IDs in a fixed order", () => {
  assert.deepEqual(parseSkipped(null), []);
  assert.deepEqual(parseSkipped(""), []);
  assert.deepEqual(parseSkipped("updates,bogus,invite"), ["invite", "updates"]);
  assert.equal(skippedText([]), null);
  assert.equal(skippedText(["updates", "theme"]), "theme,updates");
  // Transactions is a setup step now: an old skip of it is dropped
  assert.deepEqual(parseSkipped("transactions,theme"), ["theme"]);
});

test("a step is added and removed without touching the others", async () => {
  assert.deepEqual(
    await updateSkipped({ step: "updates", skipped: true }, "tab-1"),
    ["updates"]
  );
  assert.deepEqual(
    await updateSkipped({ step: "invite", skipped: true }, "tab-1"),
    ["invite", "updates"]
  );
  assert.equal(state.stored, "invite,updates");
  assert.deepEqual(
    await updateSkipped({ step: "updates", skipped: false }, "tab-1"),
    ["invite"]
  );
  assert.equal(state.written.at(-1).source, "tab-1");
  assert.equal(state.written.at(-1).table, "appSettings");
});

test("skipping a step twice stores it once, and clearing empties the column", async () => {
  await updateSkipped({ step: "invite", skipped: true });
  await updateSkipped({ step: "invite", skipped: true });
  assert.equal(state.stored, "invite");
  assert.deepEqual(await updateSkipped({ clear: true }), []);
  assert.equal(state.stored, null);
});

test("the envelopes step needs three amounts, or any one once Got Paid was used", () => {
  assert.equal(hasEnoughBudgets({ budgetedEnvelopes: 0, hasGotPaid: 0 }), false);
  assert.equal(hasEnoughBudgets({ budgetedEnvelopes: 2, hasGotPaid: 0 }), false);
  assert.equal(hasEnoughBudgets({ budgetedEnvelopes: 3, hasGotPaid: 0 }), true);
  assert.equal(hasEnoughBudgets({ budgetedEnvelopes: 1, hasGotPaid: 1 }), true);
  assert.equal(hasEnoughBudgets({ budgetedEnvelopes: 0, hasGotPaid: 1 }), false);
});
