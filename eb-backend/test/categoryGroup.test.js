// A deleted group and its deleted envelopes: they move to "No Group", and one
// that is restored after its group went comes back there. The database is a
// small fake in place of db/db.js.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const NO_GROUP = 2;
const state = {};

const fakeDb = {
  querySql: async (sql, values) => {
    if (sql.includes("FROM catGroup"))
      return state.groups
        .filter((catGroupID) => catGroupID === values[0])
        .map((catGroupID) => ({ catGroupID }));
    if (sql.includes("COUNT(*)")) return [{ envelopes: 0 }];
    if (sql.includes("SELECT categoryDeleted")) return state.existing;
    if (sql.includes("UPDATE category")) return state.moved.push(values);
    throw new Error(`Unexpected query: ${sql}`);
  },
  tableInsert: async (_table, row) => {
    state.saved = row;
    return { insertId: row.categoryID ?? 77 };
  },
  tableUpdate: async (_table, row) => {
    state.saved = row;
    return { affectedRows: 1 };
  },
  tableDelete: async () => ({ affectedRows: 1 }),
  transactionWrapper: (callback) => callback({}),
};
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: fakeDb,
};

const {
  createCategory,
  deleteCategoryGroup,
} = require("../db/queries/Category.queries");

beforeEach(() => {
  state.groups = [1, NO_GROUP, 5];
  state.existing = [];
  state.moved = [];
  state.saved = undefined;
});

test("deleting a group moves its deleted envelopes to No Group", async () => {
  await deleteCategoryGroup(5);
  assert.deepEqual(state.moved, [[NO_GROUP, 5]]);
});

test("a restored envelope keeps its group while that exists", async () => {
  const row = { categoryID: 9, categoryName: "Gifts", catGroupID: 5 };
  const result = await createCategory(row);
  assert.equal(state.saved.catGroupID, 5);
  assert.equal(result.catGroupID, 5);
});

test("a restored envelope whose group is gone comes back in No Group", async () => {
  const row = { categoryID: 9, categoryName: "Gifts", catGroupID: 6 };
  // Deleted for good, then only marked deleted
  for (const existing of [[], [{ categoryDeleted: 1 }]]) {
    state.existing = existing;
    const result = await createCategory(row);
    assert.equal(state.saved.catGroupID, NO_GROUP);
    assert.equal(result.catGroupID, NO_GROUP);
    assert.equal(result.insertId, 9);
  }
});

test("a new envelope isn't moved: the database refuses a missing group", async () => {
  await createCategory({ categoryName: "Gifts", catGroupID: 6 });
  assert.equal(state.saved.catGroupID, 6);
});
