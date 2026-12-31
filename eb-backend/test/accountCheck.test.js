// Marking an account as checked against the bank (checkAccount in
// Account.queries.js) on a fake database: only the app's own balance is taken.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../db/db");
let updates;
db.querySql = async (sql) => {
  assert.match(sql, /AccountPendingBalance/);
  return [{ accountID: 3, accountName: "Visa", balance: -990.71, pendingBalance: -1043.11 }];
};
db.transactionWrapper = async (callback) => callback({});
db.tableUpdate = async (table, data) => {
  updates.push({ table, data });
  return { affectedRows: 1 };
};
const { checkAccount } = require("../db/queries/Account.queries");
const { DateTime } = require("luxon");

const today = DateTime.now().toISODate();
beforeEach(() => {
  updates = [];
});

test("an account that has what the bank says is checked today", async () => {
  await checkAccount({ accountID: 3, bankBalance: -990.71, today });
  assert.deepEqual(updates, [
    { table: "account", data: { accountID: 3, accountCheckedDate: today } },
  ]);
});

test("another balance is refused with the difference, and saves nothing", async () => {
  await assert.rejects(
    checkAccount({ accountID: 3, bankBalance: -1043.11, today }),
    { status: 400, message: /-990\.71 in the app .* -1043\.11 at the bank, a difference of -52\.40/ }
  );
  await assert.rejects(checkAccount({ accountID: 9, bankBalance: 0, today }), {
    status: 404,
  });
  assert.deepEqual(updates, []);
});
