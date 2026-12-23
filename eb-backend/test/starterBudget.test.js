// The getting-started checklist's starter set: the lists themselves
// (utils/starterBudget.js), and the query that inserts them,
// createStarterEnvelopes. The database is a small
// fake in place of db/db.js (as in portfolioActivities.test.js), so the real
// body checks run without one.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const state = {};
const reset = () => {
  state.ownEnvelopes = false;
  state.tables = { catGroup: [], category: [] };
  state.nextID = 10;
  state.transactions = 0;
};

const fakeDb = {
  querySql: async (sql) => {
    if (sql.includes("FOR UPDATE")) return [];
    if (sql.includes("categoryID NOT IN (1, 2)"))
      return [{ found: state.ownEnvelopes ? 1 : 0 }];
    if (sql.includes("FROM timeOptions")) return [{ monthly: 2, yearly: 1 }];
    throw new Error(`Unexpected query: ${sql}`);
  },
  tableInsert: async (table, row) => {
    const insertId = state.nextID++;
    const idField = { catGroup: "catGroupID", category: "categoryID" }[table];
    state.tables[table].push({ ...row, [idField]: insertId });
    return { insertId };
  },
  tableUpdate: async () => ({ affectedRows: 1 }),
  transactionWrapper: async (callback) => {
    state.transactions++;
    const before = structuredClone(state.tables);
    try {
      await callback({});
    } catch (error) {
      state.tables = before;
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

const ApiError = require("../utils/ApiError");
const {
  STARTER_GROUPS,
  starterEnvelopeBodies,
} = require("../utils/starterBudget");
const { createStarterEnvelopes } = require("../db/queries/Category.queries");

const STARTS_WITH_EMOJI = /^\p{Extended_Pictographic}/u;
const FREQUENCIES = { monthly: 2, yearly: 1 };

const refused = (pattern) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  assert.match(error.message, pattern);
  return true;
};

beforeEach(reset);

test("every starter envelope starts with an emoji; groups are plain", () => {
  const envelopes = STARTER_GROUPS.flatMap((group) => group.envelopes);
  for (const name of envelopes.map((e) => e.name))
    assert.match(name, STARTS_WITH_EMOJI, name);
  for (const group of STARTER_GROUPS)
    assert.doesNotMatch(group.name, STARTS_WITH_EMOJI, group.name);
});

test("no starter group is a built-in one", () => {
  const names = STARTER_GROUPS.map((group) => group.name);
  assert.ok(!names.includes("Built-in") && !names.includes("No Group"));
  assert.equal(new Set(names).size, names.length);
});

test("starter envelopes are $0 and monthly, Yearly Bills yearly, in their group", () => {
  const irregular = STARTER_GROUPS.find((group) => group.name === "Irregular");
  assert.deepEqual(starterEnvelopeBodies(irregular, 7, FREQUENCIES), [
    { categoryName: "🎁 Gifts", catGroupID: 7, categoryBudget: 0, categoryHidden: false, timeOpID: 2 },
    { categoryName: "📅 Yearly Bills", catGroupID: 7, categoryBudget: 0, categoryHidden: false, timeOpID: 1 },
  ]);
});

test("the starter envelopes go in with their groups, in one transaction", async () => {
  const { groups, envelopes } = await createStarterEnvelopes("tab");
  assert.equal(state.transactions, 1);
  assert.deepEqual(
    state.tables.catGroup.map((row) => row.catGroupName),
    STARTER_GROUPS.map((group) => group.name)
  );
  const count = STARTER_GROUPS.reduce((sum, group) => sum + group.envelopes.length, 0);
  assert.equal(state.tables.category.length, count);
  // Each envelope is in the group saved just before it, read as a POST body is
  const housing = groups.find((group) => group.catGroupName === "Housing");
  const rent = envelopes.find((row) => row.categoryName === "🏠 Rent or Mortgage");
  assert.equal(rent.catGroupID, housing.catGroupID);
  assert.equal(rent.categoryBudgetFormula, null);
  assert.equal(rent.timeOpID, 2);
  // The answer holds the rows as saved, with their IDs
  assert.deepEqual(envelopes, state.tables.category);
  assert.deepEqual(groups, state.tables.catGroup);
});

test("a budget with envelopes of its own gets no starter envelopes", async () => {
  state.ownEnvelopes = true;
  await assert.rejects(
    createStarterEnvelopes("tab"),
    refused(/already has envelopes/)
  );
  assert.deepEqual(state.tables.catGroup, []);
  assert.deepEqual(state.tables.category, []);
});
