// Services/prices.service.js: Yahoo's split-adjusted closes turned back into
// real prices, and the mock's split (PRICE_SOURCE=mock, as the e2e backend).
const test = require("node:test");
const assert = require("node:assert/strict");
const { Settings } = require("luxon");
const { history, isPriceRange, priceHistory, realCloses } = require("../Services/prices.service");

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

test("a price chart's points and the close its change counts from", async (t) => {
  const now = Settings.now;
  t.after(() => {
    delete process.env.PRICE_SOURCE;
    Settings.now = now;
  });
  process.env.PRICE_SOURCE = "mock";
  // A Tuesday, 11 a.m. in Toronto
  Settings.now = () => Date.parse("2022-12-20T16:00:00Z");

  // The day: every five minutes, against the close before
  const day = await priceHistory("XEQT.TO", "1D", "CAD");
  assert.deepEqual(day.base, { date: "2022-12-19", close: 160 });
  assert.equal(day.points.length, 78);
  assert.deepEqual(day.points[0], {
    at: "2022-12-20T14:30:00.000Z",
    date: "2022-12-20",
    close: 160,
  });
  assert.equal(day.points.at(-1).close, 160, "ends at the day's close");

  // The week: every half hour since the close a week ago
  const week = await priceHistory("XEQT.TO", "1W", "CAD");
  assert.equal(week.base.date, "2022-12-13");
  assert.equal(week.points[0].date, "2022-12-14");
  assert.equal(week.points.length, 5 * 13);

  // Longer: a close a day, from the last one on or before the start (Nov 20
  // is a Sunday; the year before ended on a Friday)
  const month = await priceHistory("XEQT.TO", "1M", "CAD");
  assert.equal(month.base.date, "2022-11-18");
  assert.deepEqual(month.points[0], month.base);
  assert.equal(month.points.at(-1).date, "2022-12-20");
  const year = await priceHistory("XEQT.TO", "YTD", "CAD");
  assert.equal(year.base.date, "2021-12-31");

  // Prices stay adjusted for splits, so SPLT.TO's isn't a drop
  const split = await priceHistory("SPLT.TO", "1M", "CAD");
  assert.ok(split.points.every((point) => point.close === 80));

  // A range that ended in the past: a Sunday's day is the Friday before, with
  // the trading days on either side of it
  const past = await priceHistory("XEQT.TO", "1D", "CAD", "2022-12-04");
  assert.equal(past.base.date, "2022-12-01");
  assert.ok(past.points.every((point) => point.date === "2022-12-02"));
  assert.equal(past.points.length, 78);
  assert.equal(past.next, "2022-12-05");
  const pastWeek = await priceHistory("XEQT.TO", "1W", "CAD", "2022-12-09");
  assert.equal(pastWeek.base.date, "2022-12-02");
  assert.equal(pastWeek.points.at(-1).date, "2022-12-09");

  // Yahoo keeps minutes for two months and hours for two years; then a week
  // is a close a day, and a day has no chart
  const hours = await priceHistory("XEQT.TO", "1D", "CAD", "2022-06-15");
  assert.equal(hours.points.length, 7);
  const closes = await priceHistory("XEQT.TO", "1W", "CAD", "2020-06-15");
  assert.deepEqual(closes.points[0], closes.base);
  assert.equal(closes.points.length, 6);
  const none = await priceHistory("XEQT.TO", "1D", "CAD", "2020-06-15");
  assert.deepEqual(none.points, []);

  assert.equal(isPriceRange("5Y"), true);
  assert.equal(isPriceRange("toString"), false);
});
