// createActivities (bulk create, and the undo of a bulk delete) and the checks
// that moved out of the Portfolio route. The database is a small fake in place
// of db/db.js, so the real checks and the real ledger run without one.
const { test, beforeEach } = require("node:test");
const assert = require("node:assert/strict");

const state = { activities: [], nextID: 100 };

const fakeDb = {
  querySql: async (sql, values = []) => {
    if (sql.includes("FROM transaction t")) return [];
    if (sql.includes("FROM portfolioAccount"))
      return [{ portfolioAccountID: 1 }, { portfolioAccountID: 2 }];
    if (sql.includes("SELECT securityCurrency"))
      return values[0] === 1 ? [{ securityCurrency: "CAD" }] : [];
    if (sql.includes("WHERE a.activityID = ?"))
      return state.activities.filter((row) => row.activityID === values[0]);
    if (sql.includes("WHERE a.portfolioAccountID = ?"))
      return state.activities.filter(
        (row) => row.portfolioAccountID === values[0]
      );
    throw new Error(`Unexpected query: ${sql}`);
  },
  tableInsert: async (_table, row) => {
    const activityID = row.activityID ?? state.nextID++;
    state.activities.push({ ...row, activityID });
    return { insertId: activityID };
  },
  transactionWrapper: async (callback) => {
    const before = [...state.activities];
    try {
      await callback({});
    } catch (error) {
      state.activities = before;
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

const { DateTime } = require("luxon");
const { createActivities } = require("../db/queries/Portfolio.queries");
const {
  refreshPrices,
  saveManualPrice,
} = require("../db/queries/PortfolioPrices.queries");

const trade = (activityType, activityDate, activityQuantity, extra = {}) => ({
  portfolioAccountID: 1,
  activityDate,
  activityType,
  securityID: 1,
  activityQuantity,
  activityPrice: 10,
  ...extra,
});

beforeEach(() => {
  state.activities = [];
  state.nextID = 100;
});

test("a sale listed before its buy is accepted, and IDs come back in the order sent", async () => {
  const ids = await createActivities([
    trade("sell", "2022-12-10", 5),
    trade("buy", "2022-12-01", 5),
  ]);
  assert.equal(state.activities.length, 2);
  const [sale, buy] = ids.map((id) =>
    state.activities.find((row) => row.activityID === id)
  );
  assert.equal(sale.activityType, "sell");
  assert.equal(buy.activityType, "buy");
});

test("on one day a sale listed first is accepted too", async () => {
  await createActivities([
    trade("sell", "2022-12-01", 5),
    trade("buy", "2022-12-01", 5),
  ]);
  const inserted = state.activities.map((row) => row.activityType);
  assert.deepEqual(inserted, ["buy", "sell"]);
});

test("a refused row leaves nothing", async () => {
  await assert.rejects(
    createActivities([
      trade("buy", "2022-12-01", 5),
      trade("buy", "2022-12-02", -1),
    ]),
    /positive shares/
  );
  assert.deepEqual(state.activities, []);
});

test("a sale of more than the batch and the ledger hold leaves nothing", async () => {
  await assert.rejects(
    createActivities([
      trade("buy", "2022-12-01", 5),
      trade("sell", "2022-12-02", 6),
    ]),
    /exceed shares held/
  );
  assert.deepEqual(state.activities, []);
});

test("a row without a required field or for an unknown account is refused", async () => {
  await assert.rejects(
    createActivities([{ activityType: "deposit", activityAmount: 5 }]),
    /portfolioAccountID is required/
  );
  await assert.rejects(
    createActivities([
      {
        portfolioAccountID: 9,
        activityDate: "2022-12-01",
        activityType: "deposit",
        activityAmount: 5,
      },
    ]),
    /Choose an investment account/
  );
  assert.deepEqual(state.activities, []);
});

test("restored rows keep their IDs, and an ID in use refuses the whole batch", async () => {
  const buy = trade("buy", "2022-12-01", 5, { activityID: 7 });
  const sale = trade("sell", "2022-12-02", 5, { activityID: 8 });
  // The sale comes first, as the grid's newest-first order gives it
  assert.deepEqual(await createActivities([sale, buy]), [8, 7]);

  await assert.rejects(
    createActivities([trade("buy", "2022-12-03", 1, { activityID: 7 })]),
    /already in use/
  );
  assert.equal(state.activities.length, 2);
});

const splitRow = (activityDate, activitySplitNew, activitySplitOld, extra = {}) => ({
  portfolioAccountID: 1,
  activityDate,
  activityType: "split",
  securityID: 1,
  activitySplitNew,
  activitySplitOld,
  ...extra,
});

test("a split keeps only its security, ratio and memo", async () => {
  const [, id] = await createActivities([
    trade("buy", "2022-12-01", 5),
    splitRow("2022-12-05", 2, 1, {
      activityQuantity: 3,
      activityPrice: 4,
      activityFee: 1,
      activityAmount: 50,
      activityBookingDate: "2022-12-07",
      activityConversionMemo: "x",
      activityMemo: "2 for 1",
    }),
  ]);
  const saved = state.activities.find((row) => row.activityID === id);
  assert.equal(saved.securityID, 1);
  assert.equal(saved.activitySplitNew, 2);
  assert.equal(saved.activitySplitOld, 1);
  assert.equal(saved.activityMemo, "2 for 1");
  for (const field of [
    "activityQuantity",
    "activityPrice",
    "activityFee",
    "activityAmount",
    "activityBookingDate",
    "activityConversionMemo",
  ])
    assert.equal(saved[field], null, field);
});

test("other types drop a split's ratio", async () => {
  const [id] = await createActivities([
    trade("buy", "2022-12-01", 5, { activitySplitNew: 2, activitySplitOld: 1 }),
  ]);
  const saved = state.activities.find((row) => row.activityID === id);
  assert.equal(saved.activitySplitNew, null);
  assert.equal(saved.activitySplitOld, null);
});

test("a split needs a security, a ratio of two different whole numbers and shares", async () => {
  const buy = trade("buy", "2022-12-01", 5);
  const refusals = [
    [splitRow("2022-12-05", 2, null), /ratio, new shares for old/],
    [splitRow("2022-12-05", 2, 2), /ratio, new shares for old/],
    [splitRow("2022-12-05", 0, 1), /whole number from 1 to 10000/],
    [splitRow("2022-12-05", 10001, 1), /whole number from 1 to 10000/],
    [splitRow("2022-12-05", 2.5, 1), /whole number from 1 to 10000/],
    [splitRow("2022-12-05", 2, 1, { securityID: null }), /Choose a security/],
    // Nothing held before the buy
    [splitRow("2022-11-30", 2, 1), /no shares of this security to split/],
  ];
  for (const [row, pattern] of refusals) {
    await assert.rejects(createActivities([buy, row]), pattern, JSON.stringify(row));
    assert.deepEqual(state.activities, []);
  }
});

test("saveManualPrice refuses anything but a positive number", async () => {
  for (const close of [0, -1, "5", null, undefined, Infinity, 1e10])
    await assert.rejects(
      saveManualPrice(1, "2022-12-01", close, "source"),
      /Enter a positive closing price/,
      String(close)
    );
});

test("refreshPrices refuses a date after tomorrow", async () => {
  const later = DateTime.now().plus({ days: 2 }).toISODate();
  await assert.rejects(refreshPrices(later, false, "source"), /future prices/);
});
