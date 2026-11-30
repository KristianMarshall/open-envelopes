// deleteCategory: the balance transfer's date is the user's `today`, and the
// transfer and the delete (or the soft delete after a foreign-key refusal)
// run in one transaction. The database is a small fake in place of db/db.js.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const { DateTime } = require("luxon");

const state = {};
const reset = () => {
  state.balance = 25;
  state.referenced = false;
  state.calls = [];
};

const fakeDb = {
  querySql: async (sql) => {
    if (sql.includes("portfolioAccount")) return [];
    if (sql.includes("CategoryBalance"))
      return [{ categoryID: 5, Balance: state.balance }];
    throw new Error(`Unexpected query: ${sql}`);
  },
  tableInsert: async (table, row, _source, connection) => {
    state.calls.push(["insert", table, row, Boolean(connection)]);
    return { insertId: 77 };
  },
  tableUpdate: async (table, row, _id, _source, connection) => {
    state.calls.push(["update", table, row, Boolean(connection)]);
    return { affectedRows: 1 };
  },
  tableDelete: async (table, _id, _value, _source, connection) => {
    state.calls.push(["delete", table, undefined, Boolean(connection)]);
    if (state.referenced)
      throw Object.assign(new Error("referenced"), {
        code: "ER_ROW_IS_REFERENCED_2",
      });
    return { affectedRows: 1 };
  },
  transactionWrapper: async (callback) => {
    state.calls.push(["begin"]);
    try {
      await callback({});
      state.calls.push(["commit"]);
    } catch (error) {
      state.calls.push(["rollback"]);
      throw error;
    }
  },
};
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: fakeDb,
};

const { deleteCategory } = require("../db/queries/Category.queries");

beforeEach(reset);

const today = DateTime.now().toISODate();

test("moving the balance needs the user's local date", async () => {
  for (const bad of [undefined, "tomorrow", "2000-01-01"])
    await assert.rejects(
      deleteCategory({ id: 5, moveBalance: true, today: bad }),
      { status: 400 },
      String(bad)
    );
  assert.deepEqual(state.calls, []);
});

test("a delete that moves nothing needs no date", async () => {
  state.balance = 0;
  await deleteCategory({ id: 5 });
  assert.deepEqual(
    state.calls.map((call) => call[0]),
    ["begin", "delete", "commit"]
  );
});

test("a balance that isn't moved refuses the delete", async () => {
  await assert.rejects(deleteCategory({ id: 5 }), { status: 400 });
  assert.deepEqual(state.calls, []);
});

test("the transfer is dated today and made with the delete in one transaction", async () => {
  const result = await deleteCategory({ id: 5, moveBalance: true, today });
  assert.equal(result.transferID, 77);
  const [, , transfer, onConnection] = state.calls[1];
  assert.equal(transfer.catTranDate, today);
  assert.equal(transfer.catTranAmt, 25);
  assert.ok(onConnection);
  assert.deepEqual(
    state.calls.map((call) => call[0]),
    ["begin", "insert", "delete", "commit"]
  );
});

test("a referenced envelope is marked deleted inside the same transaction", async () => {
  state.referenced = true;
  const result = await deleteCategory({ id: 5, moveBalance: true, today });
  assert.equal(result.transferID, 77);
  assert.deepEqual(
    state.calls.map((call) => call[0]),
    ["begin", "insert", "delete", "update", "commit"]
  );
  assert.equal(state.calls[3][2].categoryDeleted, true);
  assert.ok(state.calls[3][3]);
});
