// Which lines of a statement an account may have already
// (utils/matchTransactions.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { matchTransactions } = require("../utils/matchTransactions");

const row = (date, amount, vendorName) => ({ date, amount, vendorName });
const saved = (transactionID, transactionDate, transactionAmt, vendorName = null) => ({
  transactionID,
  transactionDate,
  transactionAmt,
  transactionMemo: null,
  vendorName,
});
const matched = (rows, transactions) =>
  matchTransactions(rows, transactions).map(
    (match) => match && [match.transaction.transactionID, match.sameDay]
  );

test("the same amount and day is a match, a few days apart a possible one", () => {
  const rows = [row("2022-12-05", -10), row("2022-12-05", -20), row("2022-12-05", -30)];
  const transactions = [
    saved(1, "2022-12-05", -10),
    saved(2, "2022-12-01", -20),
    saved(3, "2022-12-12", -30),
  ];
  assert.deepEqual(matched(rows, transactions), [[1, true], [2, false], null]);
});

test("one transaction matches one row: two equal coffees are two coffees", () => {
  const rows = [row("2022-12-05", -4), row("2022-12-05", -4)];
  assert.deepEqual(matched(rows, [saved(1, "2022-12-05", -4)]), [[1, true], null]);
});

test("of two on a day, the one at the same place is the match", () => {
  const rows = [row("2022-12-05", -4, "Bakery"), row("2022-12-05", -4, "Cafe")];
  assert.deepEqual(matched(rows, [saved(1, "2022-12-05", -4, "cafe")]), [null, [1, true]]);
});
