// snapshot() leaves out what belongs to deleted accounts. The database is a
// small fake in place of db/db.js.
const { test } = require("node:test");
const assert = require("node:assert/strict");

const deposit = (activityID, portfolioAccountID) => ({
  activityID,
  portfolioAccountID,
  activityType: "deposit",
  activityDate: "2022-12-01",
  activityAmount: 100,
});

const fakeDb = {
  querySql: async (sql) => {
    // Account 2 is deleted: it isn't read, but its activities are
    if (sql.includes("SELECT * FROM portfolioAccount"))
      return [{ portfolioAccountID: 1, portfolioAccountName: "TFSA" }];
    if (sql.includes("FROM portfolioActivity"))
      return [deposit(10, 1), deposit(11, 2)];
    return [];
  },
};
const dbPath = require.resolve("../db/db");
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: fakeDb,
};

const { snapshot } = require("../db/queries/Portfolio.queries");

test("the activities of a deleted account aren't listed", async () => {
  const { accounts, activities } = await snapshot("2022-12-20");
  assert.equal(accounts.length, 1);
  assert.deepEqual(
    activities.map((row) => row.activityID),
    [10]
  );
});
