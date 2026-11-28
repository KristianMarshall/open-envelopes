// The getting-started checklist's starter set: the lists themselves
// (utils/starterBudget.js), and the two queries that insert them,
// createStarterEnvelopes and createStarterAccounts. The database is a small
// fake in place of db/db.js (as in portfolioActivities.test.js), so the real
// body checks run without one.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const state = {};
const reset = () => {
  state.ownEnvelopes = false;
  state.tables = { catGroup: [], category: [], account: [], transaction: [] };
  state.nextID = 10;
  state.transactions = 0;
};

const fakeDb = {
  querySql: async (sql, values = []) => {
    if (sql.includes("FOR UPDATE")) return [];
    if (sql.includes("categoryID NOT IN (1, 2)"))
      return [{ found: state.ownEnvelopes ? 1 : 0 }];
    if (sql.includes("FROM timeOptions")) return [{ monthly: 2, yearly: 1 }];
    if (sql.includes("endTransactionID IS NULL"))
      return [{ found: state.tables.account.length > 0 ? 1 : 0 }];
    if (sql.includes("WHERE accountName = ?"))
      return state.tables.account.filter(
        (row) => row.accountName === values[0] && row.accountID !== values[1]
      );
    if (sql.includes("WHERE accountID IN (?)"))
      return state.tables.account.filter((row) =>
        values[0].includes(row.accountID)
      );
    throw new Error(`Unexpected query: ${sql}`);
  },
  tableInsert: async (table, row) => {
    const insertId = state.nextID++;
    const idField = { catGroup: "catGroupID", category: "categoryID", account: "accountID", transaction: "transactionID" }[table];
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
  STARTER_ACCOUNTS,
  STARTER_GROUPS,
  starterAccountBodies,
  starterEnvelopeBodies,
} = require("../utils/starterBudget");
const { createStarterEnvelopes } = require("../db/queries/Category.queries");
const { createStarterAccounts } = require("../db/queries/Account.queries");

const STARTS_WITH_EMOJI = /^\p{Extended_Pictographic}/u;
const FREQUENCIES = { monthly: 2, yearly: 1 };

const refused = (pattern) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  assert.match(error.message, pattern);
  return true;
};

beforeEach(reset);

test("every starter account and envelope starts with an emoji; groups are plain", () => {
  const envelopes = STARTER_GROUPS.flatMap((group) => group.envelopes);
  for (const name of [...STARTER_ACCOUNTS, ...envelopes.map((e) => e.name)])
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

test("starter accounts are $0 budget accounts starting on the given day", () => {
  assert.deepEqual(starterAccountBodies("2022-12-20"), [
    { accountName: "💳 Spending", startingBalance: 0, startingDate: "2022-12-20" },
    { accountName: "💰 Savings", startingBalance: 0, startingDate: "2022-12-20" },
    { accountName: "📈 Investing", startingBalance: 0, startingDate: "2022-12-20" },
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

test("the starter accounts go in at $0 with no start transaction, in one transaction", async () => {
  const accounts = await createStarterAccounts("2022-12-20", "tab");
  assert.equal(state.transactions, 1);
  assert.deepEqual(
    accounts.map((row) => row.accountName),
    STARTER_ACCOUNTS
  );
  assert.deepEqual(state.tables.transaction, []);
  assert.equal(accounts[0].startingBalance, undefined);
});

test("a budget with an account gets no starter accounts", async () => {
  state.tables.account.push({ accountID: 1, accountName: "Chequing" });
  await assert.rejects(
    createStarterAccounts("2022-12-20", "tab"),
    refused(/already has accounts/)
  );
  assert.equal(state.tables.account.length, 1);
});
