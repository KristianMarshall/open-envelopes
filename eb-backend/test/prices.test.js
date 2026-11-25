// Services/prices.service.js: Yahoo's split-adjusted closes turned back into
// real prices, and the mock's split (PRICE_SOURCE=mock, as the e2e backend).
const test = require("node:test");
const assert = require("node:assert/strict");
const { history, realCloses } = require("../Services/prices.service");

const quotes = [
  ["2020-08-27", 125.01],
  ["2020-08-28", 124.81],
  ["2020-08-31", 129.04],
  ["2020-09-01", 134.18],
];

test("closes before a split are multiplied back by its ratio", () => {
  // AAPL split 4 for 1 on Aug 31, 2020; its close that day is post-split
  const splits = [{ date: "2020-08-31", splitNew: 4, splitOld: 1 }];
  assert.deepEqual(realCloses(quotes, splits), [
    ["2020-08-27", 500.04],
    ["2020-08-28", 499.24],
    ["2020-08-31", 129.04],
    ["2020-09-01", 134.18],
  ]);
});

test("two splits multiply, and a reverse split divides", () => {
  const splits = [
    { date: "2020-08-28", splitNew: 2, splitOld: 1 },
    { date: "2020-09-01", splitNew: 1, splitOld: 4 },
  ];
  assert.deepEqual(realCloses(quotes, splits), [
    ["2020-08-27", 62.505],
    ["2020-08-28", 31.2025],
    ["2020-08-31", 32.26],
    ["2020-09-01", 134.18],
  ]);
});

test("without splits the closes are as Yahoo gave them", () => {
  assert.deepEqual(realCloses(quotes, []), quotes);
});

test("the mock's SPLT.TO splits 2 for 1 on Dec 1, 2022", async (t) => {
  t.after(() => delete process.env.PRICE_SOURCE);
  process.env.PRICE_SOURCE = "mock";
  const { closes, splits } = await history("SPLT.TO", "2022-11-28", "2022-12-02");
  assert.deepEqual(closes, [
    ["2022-11-28", 160],
    ["2022-11-29", 160],
    ["2022-11-30", 160],
    ["2022-12-01", 80],
    ["2022-12-02", 80],
  ]);
  assert.deepEqual(splits, [{ date: "2022-12-01", splitNew: 2, splitOld: 1 }]);

  const later = await history("SPLT.TO", "2022-12-05", "2022-12-06");
  assert.deepEqual(later.splits, [], "only the splits in the span");
  assert.deepEqual(later.closes, [["2022-12-05", 80], ["2022-12-06", 80]]);

  const other = await history("XEQT.TO", "2022-11-28", "2022-11-28");
  assert.deepEqual(other, { closes: [["2022-11-28", 160]], splits: [] });
});
