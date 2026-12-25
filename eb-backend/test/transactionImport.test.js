// The CSV import's body check and the transfers that cover its history
// (TransactionImport.queries.js), and the starting balance correction
// (StartingBalance.queries.js) on a fake database that answers its two reads.
const { test } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../db/db");
const state = { reads: [], updates: [] };
db.querySql = async (sql) =>
  sql.includes("FOR UPDATE") ? [] : state.reads.shift();
db.tableUpdate = async (table, data, idField, session) => {
  state.updates.push({ table, data, session });
};
const {
  importFromBody,
  coveringTransfers,
} = require("../db/queries/TransactionImport.queries");
const { keepBalances } = require("../db/queries/StartingBalance.queries");

const line = {
  transactionDate: "2026-12-01",
  transactionAmt: -5,
  categoryID: 5,
  transactionMemo: "Shop",
};

test("an import's rows go into its account, with their vendors apart", () => {
  const result = importFromBody({
    accountID: 3,
    rows: [{ ...line, accountID: 9, vendorName: " Shop " }, line],
    file: { shape: "names|date", choices: { swap: true } },
    posted: [{ transactionID: 7, transactionAmt: -8.2, other: 1 }],
  });
  assert.deepEqual(
    result.rows.map((row) => row.accountID),
    [3, 3]
  );
  assert.equal(result.rows[0].vendorName, undefined);
  assert.deepEqual(result.vendorNames, ["Shop", ""]);
  assert.deepEqual(result.file, {
    shape: "names|date",
    choices: '{"swap":true}',
  });
  assert.deepEqual(result.posted, [
    { transactionID: 7, transactionAmt: -8.2 },
  ]);
});

test("an import refuses a bad row, balance or number of rows", () => {
  const refuses = (body, message) =>
    assert.throws(
      () => importFromBody({ accountID: 3, rows: [line], ...body }),
      message
    );
  refuses({ rows: [] }, /1 to 500/);
  refuses({ rows: Array(501).fill(line) }, /1 to 500/);
  refuses({ rows: [{ ...line, transactionAmt: "x" }] }, /transactionAmt/);
  refuses({ balance: { amount: 5 } }, /date/);
  refuses({ posted: [{ transactionID: 7 }] }, /transactionAmt is required/);
});

test("history is covered by one transfer per envelope and month", () => {
  const row = (transactionDate, transactionAmt, categoryID) => ({
    transactionDate,
    transactionAmt,
    categoryID,
  });
  const rows = [
    row("2026-10-03", -10.1, 5),
    row("2026-10-20", -20.2, 5),
    row("2026-11-02", -7, 5),
    row("2026-11-05", 9, 6), // a refund
    row("2026-11-06", 500, 1), // income
    row("2026-11-07", -50, 2), // an account transfer
    row("2026-12-01", -99, 5), // the balance's day isn't history
  ];
  const brief = coveringTransfers(rows, "2026-12-01").map((transfer) => [
    transfer.catTranDate,
    transfer.catTranAmt,
    transfer.fromCategoryID,
    transfer.toCategoryID,
  ]);
  assert.deepEqual(brief, [
    ["2026-10-20", 30.3, 1, 5],
    ["2026-11-02", 7, 1, 5],
    ["2026-11-05", 9, 6, 1],
  ]);
  assert.deepEqual(coveringTransfers(rows, null), []);
});

test("a change to history corrects the starting balance the other way", async () => {
  const account = {
    accountID: 3,
    accountName: "Chequing",
    accountBalanceDate: "2026-12-01",
    startTransactionID: 8,
    startAmount: 1000,
    total: 0,
    oldest: null,
  };
  state.reads = [
    [account],
    [{ ...account, total: -50, oldest: "2026-11-20" }],
  ];
  assert.deepEqual(await keepBalances([3], {}, async () => {}), [
    {
      accountID: 3,
      accountName: "Chequing",
      amount: 50,
      balanceDate: "2026-12-01",
    },
  ]);
  assert.deepEqual(state.updates, [
    {
      table: "transaction",
      data: {
        transactionID: 8,
        transactionAmt: 1050,
        transactionDate: "2026-11-20",
      },
      session: undefined,
    },
  ]);

  // Nothing older changed: nothing to correct
  state.updates = [];
  state.reads = [[account], [account]];
  assert.deepEqual(await keepBalances([3], {}, async () => {}), []);
  assert.deepEqual(state.updates, []);
});
