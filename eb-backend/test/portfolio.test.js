const test = require("node:test");
const assert = require("node:assert/strict");
const { portfolioAt } = require("../utils/portfolio");

const rows = [
  { activityID: 1, activityDate: "2026-11-01", activityType: "deposit", activityAmount: 100 },
  { activityID: 2, activityDate: "2026-11-04", activityType: "buy", securityID: 1, securityCurrency: "USD", activityQuantity: 0.2582, activityNativeAmount: 34.98, activityPrice: 135.5065, activityAmount: -49.63 },
  { activityID: 3, activityDate: "2026-11-05", activityType: "sell", securityID: 1, securityCurrency: "USD", activityQuantity: 0.1291, activityBookingDate: "2026-11-06", activityAmount: 30 },
];
const prices = new Map([[1, 160]]);

test("statement cash uses the broker debit once and removes average cost on a partial sale", () => {
  const bought = portfolioAt(rows, "2026-11-04", prices, 1.4);
  assert.equal(bought.cash, 50.37);
  assert.equal(bought.holdings[0].shares, 0.2582);
  assert.equal(bought.holdings[0].cost, 49.63);
  const sold = portfolioAt(rows, "2026-11-06", prices, 1.4);
  assert.equal(sold.cash, 80.37);
  assert.equal(sold.holdings[0].shares, 0.1291);
  assert.equal(sold.value, 109.29);
  assert.equal(sold.realized[2026], 5.19);
});

test("missing FX or cash not booked by cutoff prevents a complete account total", () => {
  assert.equal(portfolioAt(rows, "2026-11-04", prices).value, null);
  const pending = portfolioAt(rows, "2026-11-05", prices, 1.4);
  assert.equal(pending.cash, 50.37);
  assert.equal(pending.value, null);
});

test("a historical sale can't use shares acquired later", () => {
  assert.throws(() => portfolioAt(rows.slice(2), "2026-11-06"), /exceed shares/);
});
