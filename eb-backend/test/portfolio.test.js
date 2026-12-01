// utils/portfolio.js: holdings, cash, gains and values worked out from
// activities, prices and USD/CAD rates.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  byDateThenID,
  activityFromTransfer,
  portfolioAt,
  marketOn,
  valueHistory,
  holdingHistory,
  splitHints,
  signedAmount,
  tradeAmount,
  rateFromAmount,
  feeFromAmount,
} = require("../utils/portfolio");

const USD = { securityID: 1, securityCurrency: "USD" };
const CAD = { securityID: 2, securityCurrency: "CAD" };

let nextID = 1;
/** An activity row as readActivities gives it (account 1 unless given). */
const activity = (fields) => ({
  activityID: nextID++,
  portfolioAccountID: 1,
  activityBookingDate: null,
  activityFillTime: null,
  activityNativeAmount: null,
  activityFee: null,
  ...fields,
});

const deposit = (date, amount, fields) =>
  activity({
    activityDate: date,
    activityType: "deposit",
    activityAmount: amount,
    ...fields,
  });

// Closes per securityID as marketOn gives them, dated long before any split
const closes = (entries) =>
  new Map(entries.map(([id, close]) => [id, { close, date: "2000-01-01" }]));
const usdPrices = (price) => closes([[USD.securityID, price]]);

test("the Questrade sample buy uses the broker's fill and CAD debit once", () => {
  // 0.2582 shares at USD 135.5065, a reported fill of USD 34.98 and no fee;
  // Questrade debited CAD 49.63 (1 CAD = 0.7050 USD), conversion included
  const rows = [
    deposit("2026-11-01", 100),
    activity({
      ...USD,
      activityDate: "2026-11-04",
      activityFillTime: "2026-11-04T11:07-05:00",
      activityType: "buy",
      activityQuantity: 0.2582,
      activityPrice: 135.5065,
      activityNativeAmount: 34.98,
      activityAmount: -49.63,
      activityConversionRate: 0.705,
    }),
  ];
  const usdToCad = 1 / 0.705;
  const result = portfolioAt(rows, "2026-11-04", usdPrices(135.5065), usdToCad);

  assert.equal(result.cash, 50.37);
  assert.equal(result.pendingCash, 0);
  const [holding] = result.holdings;
  assert.equal(holding.shares, 0.2582);
  assert.equal(holding.cost, 49.63, "the CAD cost is the debit, no fee added");
  assert.equal(holding.avgCost, 135.4764, "USD 34.98 / 0.2582 shares");
  const marketValue = Math.round(0.2582 * 135.5065 * usdToCad * 100) / 100;
  assert.equal(holding.value, marketValue);
  assert.equal(result.value, Math.round((50.37 + marketValue) * 100) / 100);
});

test("a known CAD amount booked later is pending cash, and the value is complete", () => {
  const rows = [
    deposit("2026-11-01", 100),
    activity({
      ...USD,
      activityDate: "2026-11-04",
      activityType: "buy",
      activityQuantity: 0.2582,
      activityPrice: 135.5065,
      activityNativeAmount: 34.98,
      activityAmount: -49.63,
    }),
    activity({
      ...USD,
      activityDate: "2026-11-05",
      activityType: "sell",
      activityQuantity: 0.1291,
      activityPrice: 150,
      activityBookingDate: "2026-11-07",
      activityAmount: 30,
    }),
  ];
  const sold = portfolioAt(rows, "2026-11-05", usdPrices(160), 1.4);
  assert.equal(sold.cash, 50.37, "only what was booked by the cutoff");
  assert.equal(sold.pendingCash, 30);
  assert.equal(sold.holdings[0].shares, 0.1291);
  // 50.37 + 30 + 0.1291 shares * 160 * 1.4 (28.92)
  assert.equal(sold.value, 109.29);
  assert.equal(sold.realized[2026], 5.19, "30 less half of the 49.63 cost");

  const booked = portfolioAt(rows, "2026-11-07", usdPrices(160), 1.4);
  assert.equal(booked.cash, 80.37);
  assert.equal(booked.pendingCash, 0);
  assert.equal(booked.value, 109.29);
});

test("only a missing CAD amount, price or rate makes a value incomplete", () => {
  const rows = [
    deposit("2026-11-01", 100),
    activity({
      ...USD,
      activityDate: "2026-11-02",
      activityType: "buy",
      activityQuantity: 2,
      activityPrice: 10,
      activityAmount: -28,
    }),
    // Sold, but the USD proceeds aren't converted yet
    activity({
      ...USD,
      activityDate: "2026-11-04",
      activityType: "sell",
      activityQuantity: 1,
      activityPrice: 10,
      activityAmount: null,
    }),
  ];
  const valueOn = (date, prices, rate) =>
    portfolioAt(rows, date, prices, rate).value;

  assert.equal(valueOn("2026-11-03", usdPrices(10), 1.4), 100);
  assert.equal(valueOn("2026-11-04", usdPrices(10), 1.4), null, "no amount");
  assert.equal(valueOn("2026-11-03", usdPrices(10), null), null, "no rate");
  assert.equal(valueOn("2026-11-03", new Map(), 1.4), null, "no price");
});

test("a USD average cost is in USD and doesn't move with the rate", () => {
  const rows = [
    deposit("2026-01-02", 5000),
    activity({
      ...USD,
      activityDate: "2026-01-05",
      activityType: "buy",
      activityQuantity: 10,
      activityPrice: 100,
      activityFee: 5,
      activityAmount: -1400,
    }),
    activity({
      ...USD,
      activityDate: "2026-02-05",
      activityType: "buy",
      activityQuantity: 10,
      activityPrice: 110,
      activityNativeAmount: 1100,
      activityAmount: -1500,
    }),
  ];
  for (const rate of [1.3, 1.45]) {
    const [holding] = portfolioAt(rows, "2026-03-01", usdPrices(120), rate).holdings;
    assert.equal(holding.avgCost, 105.25, "(1000 + 5 + 1100) / 20 shares");
    assert.equal(holding.cost, 2900, "the CAD cost basis");
    assert.equal(holding.value, 20 * 120 * rate);
  }

  rows.push(
    activity({
      ...USD,
      activityDate: "2026-03-02",
      activityType: "sell",
      activityQuantity: 5,
      activityPrice: 120,
      activityAmount: 840,
    })
  );
  const [holding] = portfolioAt(rows, "2026-03-02", usdPrices(120), 1.4).holdings;
  assert.equal(holding.avgCost, 105.25, "a sale keeps the average");
  assert.equal(holding.cost, 2175);
});

test("partial sales remove shares at average cost and book realized gains", () => {
  const rows = [
    deposit("2026-01-02", 1000),
    activity({
      ...CAD,
      activityDate: "2026-01-05",
      activityType: "buy",
      activityQuantity: 10,
      activityPrice: 20,
      activityFee: 5,
      activityAmount: -205,
    }),
    activity({
      ...CAD,
      activityDate: "2026-02-05",
      activityType: "sell",
      activityQuantity: 4,
      activityPrice: 25,
      activityAmount: 100,
    }),
  ];
  const partly = portfolioAt(rows, "2026-02-05", closes([[CAD.securityID, 25]]));
  assert.equal(partly.holdings[0].shares, 6);
  assert.equal(partly.holdings[0].cost, 123, "205 less 4/10 of it");
  assert.equal(partly.holdings[0].avgCost, 20.5);
  assert.equal(partly.realized[2026], 18, "100 less a cost of 82");
  assert.equal(partly.value, 895 + 6 * 25);

  rows.push(
    activity({
      ...CAD,
      activityDate: "2027-01-05",
      activityType: "sell",
      activityQuantity: 6,
      activityPrice: 25,
      activityAmount: 150,
    })
  );
  const soldOut = portfolioAt(rows, "2027-01-05", new Map());
  assert.deepEqual(soldOut.holdings, [], "a sold-out position is gone");
  assert.deepEqual(soldOut.realized, { 2026: 18, 2027: 27 });
  assert.equal(soldOut.value, 1045, "no price needed without holdings");
});

test("fills on one day are applied in fill-time order", () => {
  const rows = [
    deposit("2026-01-02", 1000),
    activity({
      ...CAD,
      activityDate: "2026-01-05",
      activityFillTime: "2026-01-05T15:00-05:00",
      activityType: "sell",
      activityQuantity: 1,
      activityPrice: 20,
      activityAmount: 20,
    }),
    activity({
      ...CAD,
      activityDate: "2026-01-05",
      activityFillTime: "2026-01-05T10:00-05:00",
      activityType: "buy",
      activityQuantity: 2,
      activityPrice: 20,
      activityAmount: -40,
    }),
  ];
  const result = portfolioAt(rows, "2026-01-05", closes([[CAD.securityID, 20]]));
  assert.equal(result.holdings[0].shares, 1);
});

test("a sale can't use shares bought later", () => {
  const rows = [
    activity({
      ...CAD,
      activityDate: "2026-01-05",
      activityType: "sell",
      activityQuantity: 1,
      activityPrice: 20,
      activityAmount: 20,
    }),
    activity({
      ...CAD,
      activityDate: "2026-01-06",
      activityType: "buy",
      activityQuantity: 1,
      activityPrice: 20,
      activityAmount: -20,
    }),
  ];
  assert.throws(() => portfolioAt(rows, "2026-01-06"), /exceed shares/);
});

const cadBuy = (date, shares, price, fields) =>
  activity({
    ...CAD,
    activityDate: date,
    activityType: "buy",
    activityQuantity: shares,
    activityPrice: price,
    activityAmount: -shares * price,
    ...fields,
  });

const cadSell = (date, shares, price, fields) =>
  activity({
    ...CAD,
    activityDate: date,
    activityType: "sell",
    activityQuantity: shares,
    activityPrice: price,
    activityAmount: shares * price,
    ...fields,
  });

const split = (date, splitNew, splitOld, fields) =>
  activity({
    ...CAD,
    activityDate: date,
    activityType: "split",
    activitySplitNew: splitNew,
    activitySplitOld: splitOld,
    activityAmount: null,
    ...fields,
  });

/** Closes per CAD security dated `date`. */
const cadClose = (close, date) =>
  new Map([[CAD.securityID, { close, date }]]);

test("a split multiplies the shares and keeps the cost, with no gain or cash", () => {
  const rows = [
    deposit("2026-01-02", 2000),
    cadBuy("2026-01-05", 10, 160, { activityFee: 5, activityAmount: -1605 }),
    split("2026-02-02", 2, 1),
  ];
  const before = portfolioAt(rows, "2026-01-30", cadClose(160, "2026-01-30"));
  const after = portfolioAt(rows, "2026-02-02", cadClose(80, "2026-02-02"));

  const [holding] = after.holdings;
  assert.equal(holding.shares, 20);
  assert.equal(holding.cost, 1605, "the CAD cost stays");
  assert.equal(holding.avgCost, 80.25, "(1600 + 5) / 20 shares");
  assert.equal(after.cash, before.cash, "a split has no cash");
  assert.deepEqual(after.realized, {});
  assert.equal(after.value, before.value, "20 x 80 is 10 x 160");
});

test("a split is never a missing amount", () => {
  const rows = [cadBuy("2026-01-05", 10, 160), split("2026-02-02", 2, 1)];
  assert.notEqual(
    portfolioAt(rows, "2026-02-02", cadClose(80, "2026-02-02")).value,
    null
  );
});

test("a sale after a split can use the split's shares", () => {
  const rows = [
    cadBuy("2026-01-05", 10, 160),
    split("2026-02-02", 3, 1),
    cadSell("2026-02-03", 25, 60),
  ];
  const result = portfolioAt(rows, "2026-02-03", cadClose(60, "2026-02-03"));
  assert.equal(result.holdings[0].shares, 5);
  assert.equal(result.holdings[0].cost, 266.67, "5/30 of 1600");
  assert.equal(result.realized[2026], 166.67, "1500 less 25/30 of 1600");
  assert.throws(
    () => portfolioAt([cadBuy("2026-01-05", 10, 160), cadSell("2026-02-03", 25, 60)], "2026-02-03"),
    /exceed shares/,
    "not without the split"
  );
});

test("a reverse split leaves a fraction, which a sale of it pays out", () => {
  const rows = [
    cadBuy("2026-01-05", 100, 1),
    split("2026-02-02", 1, 3),
    // Cash in lieu: the broker sells the third of a share
    cadSell("2026-02-02", 0.333333, 3, { activityAmount: 1 }),
  ];
  const result = portfolioAt(rows, "2026-02-02", cadClose(3, "2026-02-02"));
  assert.equal(result.holdings[0].shares, 33);
  assert.equal(result.holdings[0].avgCost, 3, "100 / 33.333333, kept by the sale");
  assert.equal(result.holdings[0].cost, 99);
});

test("fractional shares split like whole ones", () => {
  const rows = [cadBuy("2026-01-05", 10.5, 20), split("2026-02-02", 2, 1)];
  const [holding] = portfolioAt(rows, "2026-02-02").holdings;
  assert.equal(holding.shares, 21);
  assert.equal(holding.avgCost, 10);
});

test("a split of a security that isn't held is refused", () => {
  assert.throws(
    () => portfolioAt([split("2026-02-02", 2, 1, { securitySymbol: "XEQT.TO" })], "2026-02-02"),
    /no shares of XEQT.TO to split on 2026-02-02/
  );
  const soldOut = [
    cadBuy("2026-01-05", 10, 20),
    cadSell("2026-01-06", 10, 20),
    split("2026-02-02", 2, 1),
  ];
  assert.throws(() => portfolioAt(soldOut, "2026-02-02"), /no shares/);
  // Nor before its buy
  const early = [split("2026-01-02", 2, 1), cadBuy("2026-01-05", 10, 20)];
  assert.throws(() => portfolioAt(early, "2026-01-05"), /no shares/);
});

test("a split comes before the day's trades, whatever order they were entered", () => {
  // A buy of 20 at the split price, entered before the split of that day
  const rows = [
    cadBuy("2026-01-05", 10, 160),
    cadBuy("2026-02-02", 20, 80, { activityFillTime: "2026-02-02T10:00-05:00" }),
    cadBuy("2026-02-02", 2, 80),
    split("2026-02-02", 2, 1),
  ];
  const [holding] = portfolioAt(rows, "2026-02-02").holdings;
  assert.equal(holding.shares, 42, "10 x 2 + 20 + 2");
});

test("a close from before a split is divided by its ratio", () => {
  const rows = [cadBuy("2026-01-05", 10, 160), split("2026-02-02", 2, 1)];
  // The morning of the split, the newest close is Friday's
  const morning = portfolioAt(rows, "2026-02-02", cadClose(160, "2026-01-30"));
  assert.equal(morning.holdings[0].price, 80);
  assert.equal(morning.holdings[0].value, 1600);
  // The close on the split's day is already in split shares
  const evening = portfolioAt(rows, "2026-02-02", cadClose(81, "2026-02-02"));
  assert.equal(evening.holdings[0].price, 81);
  // Two splits after the close: 2 for 1, then 1 for 4
  rows.push(split("2026-02-03", 1, 4));
  const later = portfolioAt(rows, "2026-02-03", cadClose(160, "2026-01-30"));
  assert.equal(later.holdings[0].shares, 5);
  assert.equal(later.holdings[0].price, 320);
});

test("the one-pass value history matches valuing each day, with splits", () => {
  const activities = [
    deposit("2026-03-02", 3000),
    cadBuy("2026-03-03", 10, 100),
    split("2026-03-05", 2, 1),
    cadBuy("2026-03-06", 4, 50),
    cadSell("2026-03-09", 8, 52),
    split("2026-03-10", 1, 4),
  ];
  // No close on the first split's day, so Mar 5 uses Mar 4's
  const market = {
    prices: [
      { securityID: CAD.securityID, priceDate: "2026-03-03", priceClose: 100 },
      { securityID: CAD.securityID, priceDate: "2026-03-04", priceClose: 102 },
      { securityID: CAD.securityID, priceDate: "2026-03-06", priceClose: 50 },
      { securityID: CAD.securityID, priceDate: "2026-03-09", priceClose: 52 },
      { securityID: CAD.securityID, priceDate: "2026-03-11", priceClose: 210 },
    ],
    rates: [],
  };
  const dates = [];
  for (let day = 1; day <= 12; day++)
    dates.push(`2026-03-${String(day).padStart(2, "0")}`);

  const history = valueHistory(activities, [1], dates, market);
  for (const { date, values } of history) {
    const { prices, usdToCad } = marketOn(market, date);
    assert.equal(
      values.get(1),
      portfolioAt(activities, date, prices, usdToCad).value,
      date
    );
  }
  assert.equal(history[4].values.get(1), 2000 + 20 * 51, "Mar 5: 102 / 2");
  // Mar 10: 16 shares became 4, valued at Mar 9's 52 x 4
  assert.equal(history[9].values.get(1), 2000 - 200 + 416 + 4 * 208);
});

test("the one-pass value history matches valuing each day on its own", () => {
  const second = { portfolioAccountID: 2 };
  const activities = [
    deposit("2026-03-02", 2000),
    deposit("2026-03-03", 500, second),
    activity({
      ...USD,
      activityDate: "2026-03-03",
      activityType: "buy",
      activityQuantity: 5,
      activityPrice: 100,
      activityAmount: -700,
    }),
    activity({
      ...CAD,
      ...second,
      activityDate: "2026-03-04",
      activityType: "buy",
      activityQuantity: 10,
      activityPrice: 30,
      activityAmount: -300,
    }),
    activity({
      ...USD,
      activityDate: "2026-03-06",
      activityType: "sell",
      activityQuantity: 2,
      activityPrice: 110,
      activityBookingDate: "2026-03-09",
      activityAmount: 300,
    }),
    activity({
      ...USD,
      activityDate: "2026-03-10",
      activityType: "sell",
      activityQuantity: 1,
      activityPrice: 110,
      activityAmount: null,
    }),
    activity({
      ...CAD,
      ...second,
      activityDate: "2026-03-10",
      activityType: "dividend",
      activityAmount: 4.5,
    }),
  ];
  const market = {
    prices: [
      { securityID: 1, priceDate: "2026-03-04", priceClose: 101 },
      { securityID: 2, priceDate: "2026-03-04", priceClose: 30.5 },
      { securityID: 1, priceDate: "2026-03-06", priceClose: 109.25 },
      { securityID: 2, priceDate: "2026-03-09", priceClose: 31 },
    ],
    rates: [
      { rateDate: "2026-03-03", rateToCad: 1.39 },
      { rateDate: "2026-03-09", rateToCad: 1.41 },
    ],
  };
  const dates = [];
  for (let day = 1; day <= 12; day++)
    dates.push(`2026-03-${String(day).padStart(2, "0")}`);

  const history = valueHistory(activities, [1, 2], dates, market);
  for (const { date, values } of history) {
    const { prices, usdToCad } = marketOn(market, date);
    for (const accountID of [1, 2]) {
      const own = activities.filter((row) => row.portfolioAccountID === accountID);
      const expected = portfolioAt(own, date, prices, usdToCad).value;
      assert.equal(values.get(accountID), expected, `account ${accountID} on ${date}`);
    }
  }
  // A few points the comparison relies on
  assert.equal(history[0].values.get(1), 0, "before any activity");
  assert.equal(history[2].values.get(1), null, "no price yet on Mar 3");
  assert.equal(history[9].values.get(1), null, "an unconverted sale on Mar 10");
});

test("each holding's value and cost, added up over accounts, plus cash make the accounts' value", () => {
  const second = { portfolioAccountID: 2 };
  const activities = [
    deposit("2026-03-02", 3000),
    deposit("2026-03-02", 1000, second),
    cadBuy("2026-03-03", 10, 100),
    cadBuy("2026-03-04", 5, 102, second),
    split("2026-03-05", 2, 1),
    split("2026-03-05", 2, 1, second),
    activity({
      ...USD,
      activityDate: "2026-03-06",
      activityType: "buy",
      activityQuantity: 2,
      activityPrice: 100,
      activityAmount: -280,
    }),
    cadSell("2026-03-09", 8, 52),
    activity({ ...USD, activityDate: "2026-03-10", activityType: "sell", activityQuantity: 2, activityPrice: 110, activityAmount: 300 }),
  ];
  const market = {
    prices: [
      { securityID: CAD.securityID, priceDate: "2026-03-03", priceClose: 100 },
      { securityID: CAD.securityID, priceDate: "2026-03-04", priceClose: 102 },
      { securityID: USD.securityID, priceDate: "2026-03-06", priceClose: 101 },
      { securityID: CAD.securityID, priceDate: "2026-03-06", priceClose: 50 },
      { securityID: CAD.securityID, priceDate: "2026-03-09", priceClose: 52 },
    ],
    rates: [{ rateDate: "2026-03-05", rateToCad: 1.4 }],
  };
  const dates = [];
  for (let day = 1; day <= 11; day++)
    dates.push(`2026-03-${String(day).padStart(2, "0")}`);

  const values = valueHistory(activities, [1, 2], dates, market);
  const holdings = holdingHistory(activities, [1, 2], dates, market);
  holdings.forEach((point, index) => {
    const parts = [...point.holdings.values()].map((holding) => holding.value);
    const total = [...values[index].values.values()];
    const expected = total.includes(null)
      ? null
      : total.reduce((sum, value) => sum + value, 0);
    const actual = parts.includes(null)
      ? null
      : Math.round((point.cash + parts.reduce((sum, value) => sum + value, 0)) * 100) / 100;
    assert.equal(actual, expected, point.date);
  });

  const byDay = Object.fromEntries(holdings.map((point) => [point.date, point]));
  assert.equal(byDay["2026-03-02"].holdings.size, 0, "nothing held yet");
  assert.deepEqual(byDay["2026-03-04"].holdings.get(CAD.securityID), {
    value: 15 * 102,
    cost: 1000 + 510,
    shares: 15,
  });
  // The split doubles the shares and halves Mar 4's close; value and cost stay
  assert.deepEqual(byDay["2026-03-05"].holdings.get(CAD.securityID), {
    value: 15 * 102,
    cost: 1510,
    shares: 30,
  });
  // 8 of account 1's 20 shares sold at its average cost of 50
  assert.deepEqual(byDay["2026-03-09"].holdings.get(CAD.securityID), {
    value: 22 * 52,
    cost: 1510 - 400,
    shares: 22,
  });
  assert.equal(byDay["2026-03-06"].holdings.get(USD.securityID).value, 282.8);
  assert.equal(byDay["2026-03-10"].holdings.has(USD.securityID), false, "sold out");
  assert.equal(byDay["2026-03-11"].cash, 3000 + 1000 - 1000 - 510 - 280 + 416 + 300);
});

test("a holding's cash is unknown while an activity has no CAD amount", () => {
  const activities = [
    deposit("2026-03-02", 500),
    cadBuy("2026-03-03", 1, 100, { activityAmount: null }),
  ];
  const market = {
    prices: [{ securityID: CAD.securityID, priceDate: "2026-03-03", priceClose: 100 }],
    rates: [],
  };
  const [before, after] = holdingHistory(activities, [1], ["2026-03-02", "2026-03-03"], market);
  assert.equal(before.cash, 500);
  assert.equal(after.cash, null);
  assert.deepEqual(after.holdings.get(CAD.securityID), { value: 100, cost: null, shares: 1 });
});

test("each security's realized gain, dividends and last sale are kept, held or not", () => {
  const rows = [
    deposit("2026-01-02", 3000),
    cadBuy("2026-01-05", 10, 100),
    activity({ ...CAD, activityDate: "2026-02-01", activityType: "dividend", activityAmount: 12.5 }),
    cadSell("2026-03-02", 4, 110),
    cadSell("2026-04-01", 6, 90),
    activity({
      ...USD,
      activityDate: "2026-04-02",
      activityType: "buy",
      activityQuantity: 1,
      activityPrice: 100,
      activityAmount: -140,
    }),
    cadBuy("2026-05-04", 2, 95),
  ];
  const april = portfolioAt(rows, "2026-04-02", new Map());
  assert.deepEqual(april.securities, [
    { securityID: CAD.securityID, realized: 40 - 60, dividends: 12.5, soldOn: "2026-04-01" },
    { securityID: USD.securityID, realized: 0, dividends: 0, soldOn: null },
  ]);
  assert.equal(april.holdings.length, 1, "the CAD security is sold out");

  // Bought again: held since the new buy, with its old realized gain
  const may = portfolioAt(rows, "2026-05-04", closes([[CAD.securityID, 95]]));
  const cad = may.holdings.find((holding) => holding.securityID === CAD.securityID);
  assert.equal(cad.since, "2026-05-04");
  assert.equal(may.securities[0].realized, -20);
});

const yahooSplit = {
  securityID: CAD.securityID,
  securitySymbol: "SPLT.TO",
  splitDate: "2026-02-02",
  splitNew: 2,
  splitOld: 1,
};
const hintsFor = (rows, splits = [yahooSplit]) =>
  splitHints(splits, new Map([[1, rows]]));

test("a split Yahoo lists is pointed out to an account that held shares the day before", () => {
  assert.deepEqual(hintsFor([cadBuy("2026-01-05", 10, 160)]), [
    {
      portfolioAccountID: 1,
      securityID: CAD.securityID,
      symbol: "SPLT.TO",
      splitDate: "2026-02-02",
      splitNew: 2,
      splitOld: 1,
    },
  ]);
});

test("no hint without shares the day before the split", () => {
  assert.deepEqual(hintsFor([]), []);
  assert.deepEqual(hintsFor([cadBuy("2026-02-02", 10, 80)]), [], "bought that day");
  const soldOut = [cadBuy("2026-01-05", 10, 160), cadSell("2026-01-30", 10, 160)];
  assert.deepEqual(hintsFor(soldOut), []);
});

test("a Split of the same ratio within a week counts as the one Yahoo lists", () => {
  const buy = cadBuy("2026-01-05", 10, 160);
  assert.deepEqual(hintsFor([buy, split("2026-02-02", 2, 1)]), []);
  assert.deepEqual(hintsFor([buy, split("2026-02-05", 4, 2)]), [], "3 days later, 4 for 2");
  assert.deepEqual(hintsFor([buy, split("2026-01-26", 2, 1)]), [], "7 days before");
  assert.equal(hintsFor([buy, split("2026-01-25", 2, 1)]).length, 1, "8 days before");
  assert.equal(hintsFor([buy, split("2026-02-02", 3, 1)]).length, 1, "another ratio");
  const otherSecurity = split("2026-02-02", 2, 1, { securityID: USD.securityID });
  assert.equal(hintsFor([buy, otherSecurity]).length, 1);
});

test("each account that held the shares gets its own hint", () => {
  const second = { portfolioAccountID: 2 };
  const activities = new Map([
    [1, [cadBuy("2026-01-05", 10, 160)]],
    [2, [cadBuy("2026-01-06", 5, 160, second), split("2026-02-02", 2, 1, second)]],
    [3, []],
  ]);
  const hints = splitHints([yahooSplit], activities);
  assert.deepEqual(hints.map((hint) => hint.portfolioAccountID), [1]);
});

test("a trade's CAD amount is worked out from its fill, fee and rate", () => {
  const buy = { activityType: "buy", activityQuantity: 15, activityPrice: 32.37 };
  // 15 x 32.37 is 485.54999999999995 in floating point: still $485.55
  assert.equal(tradeAmount(buy, 1), -485.55);
  assert.equal(tradeAmount({ ...buy, activityFee: 4.95 }, 1), -490.5);
  // A USD buy at 1.338304 CAD per USD: 420 x 1.338304 = 562.08768
  const usd = { activityType: "buy", activityQuantity: 3, activityPrice: 140 };
  assert.equal(tradeAmount(usd, 1.338304), -562.09);
  // A sale's fee comes off its proceeds: 575 x 1.36071 = 782.40825
  const sale = {
    activityType: "sell",
    activityQuantity: 4,
    activityPrice: 145,
    activityFee: 5,
  };
  assert.equal(tradeAmount(sale, 1.36071), 782.41);
  // The broker's fill amount replaces shares x price
  assert.equal(tradeAmount({ ...usd, activityNativeAmount: 419.5 }, 1), -419.5);
});

test("an amount's sign follows its type", () => {
  assert.equal(signedAmount("buy", 100), -100);
  assert.equal(signedAmount("withdrawal", 100), -100);
  assert.equal(signedAmount("withdrawal", -100), -100);
  assert.equal(signedAmount("sell", -100), 100);
  assert.equal(signedAmount("deposit", 100), 100);
  assert.equal(signedAmount("dividend", -2.5), 2.5);
});

test("a typed USD amount works out the rate, to 6 places", () => {
  // The Questrade sample: CAD 49.63 for a USD 34.99 fill is 1.418405...
  const sample = {
    activityType: "buy",
    activityQuantity: 0.2582,
    activityPrice: 135.5065,
    activityNativeAmount: 34.99,
  };
  assert.equal(rateFromAmount(sample, -49.63), 1.418405);
  assert.equal(rateFromAmount(sample, 49.63), 1.418405, "either sign");
  // A buy's fee is converted with the fill: 600 / (3 x 140 + 5)
  const buy = { activityType: "buy", activityQuantity: 3, activityPrice: 140 };
  assert.equal(rateFromAmount({ ...buy, activityFee: 5 }, -600), 1.411765);
  // A sale's comes off it: 782.41 / (580 - 5)
  const sale = { ...buy, activityType: "sell", activityQuantity: 4, activityPrice: 145 };
  assert.equal(rateFromAmount({ ...sale, activityFee: 5 }, 782.41), 1.360713);
  // Nothing left to convert
  assert.equal(rateFromAmount({ ...sale, activityFee: 580 }, 10), null);
  // The rate gives the amount back
  const rate = rateFromAmount(sample, -49.63);
  assert.equal(tradeAmount(sample, rate), -49.63);
});

test("a typed CAD amount works out the fee", () => {
  const buy = { activityType: "buy", activityQuantity: 15, activityPrice: 32.37 };
  // 490.50 - 485.55 (485.54999999999995 in floating point)
  assert.equal(feeFromAmount(buy, -490.5), 4.95);
  assert.equal(feeFromAmount(buy, 485.55), 0);
  // Less than shares x price: a negative fee, which the API refuses
  assert.equal(feeFromAmount(buy, -400), -85.55);
  const sale = { ...buy, activityType: "sell" };
  assert.equal(feeFromAmount(sale, 480.6), 4.95);
  assert.equal(feeFromAmount(sale, 500), -14.45);
  // The broker's fill amount replaces shares x price
  assert.equal(feeFromAmount({ ...buy, activityNativeAmount: 486 }, -490.5), 4.5);
});

const transfer = (transactionID, transactionDate, transactionAmt, transactionMemo = null) =>
  activityFromTransfer({ transactionID, transactionDate, transactionAmt, transactionMemo }, 1);

test("money spent from a funding envelope is a deposit", () => {
  assert.deepEqual(
    Object.entries(transfer(7, "2026-03-02", -500, "TFSA contribution")).filter(
      ([, value]) => value !== null
    ),
    [
      ["transactionID", 7],
      ["gridRowID", "budget-7"],
      ["portfolioAccountID", 1],
      ["activityDate", "2026-03-02"],
      ["activityType", "deposit"],
      ["activityAmount", 500],
      ["activityMemo", "TFSA contribution"],
    ]
  );
});

test("money back into a funding envelope is a withdrawal", () => {
  const row = transfer(8, "2026-03-03", 300.25);
  assert.equal(row.activityType, "withdrawal");
  assert.equal(row.activityAmount, -300.25);
  assert.equal(row.activityMemo, null);
  assert.equal(row.activityID, null);
  assert.equal(row.securityID, null);
  assert.equal(row.activityQuantity, null);
});

test("a same-day contribution funds a buy, and transfers keep their order", () => {
  const buy = activity({
    ...CAD,
    activityDate: "2026-03-02",
    activityType: "buy",
    activityQuantity: 4,
    activityPrice: 100,
    activityAmount: -400,
  });
  const rows = [buy, transfer(7, "2026-03-02", -500), transfer(9, "2026-03-02", -50)];
  assert.deepEqual(
    rows.toSorted(byDateThenID).map((row) => row.transactionID ?? "buy"),
    [7, 9, "buy"]
  );

  const prices = closes([[CAD.securityID, 110]]);
  const result = portfolioAt(rows, "2026-03-02", prices);
  assert.equal(result.cash, 150);
  assert.equal(result.value, 590);
  assert.equal(result.holdings[0].cost, 400);
});

test("a ledger of transfers and trades values the same in one pass", () => {
  const rows = [
    transfer(7, "2026-03-02", -1000),
    activity({
      ...CAD,
      activityDate: "2026-03-02",
      activityType: "buy",
      activityQuantity: 5,
      activityPrice: 100,
      activityAmount: -500,
    }),
    deposit("2026-03-10", 25),
    transfer(8, "2026-03-20", 200),
  ];
  const market = {
    prices: [{ securityID: CAD.securityID, priceDate: "2026-03-02", priceClose: 120 }],
    rates: [],
  };
  const history = valueHistory(rows, [1], ["2026-03-02", "2026-03-31"], market);
  for (const point of history) {
    const { prices, usdToCad } = marketOn(market, point.date);
    assert.equal(
      point.values.get(1),
      portfolioAt(rows, point.date, prices, usdToCad).value
    );
  }
  // 1000 - 500 + 25 - 200 in cash, and 5 shares at 120
  assert.equal(history[1].values.get(1), 925);
});
