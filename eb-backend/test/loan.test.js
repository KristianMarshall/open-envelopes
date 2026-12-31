// The loan rules (utils/loan.js) and what a loan accepts; the browser's copy
// has the same amounts in eb-frontend/src/utils/loan.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const { loanOwed, paymentDates } = require("../utils/loan");
const { loanFromBody } = require("../db/queries/Loan.queries");

const loan = (terms) => ({
  loanKind: "fixedMortgage",
  loanRate: 4.79,
  loanPayment: 1822.62,
  loanFrequency: 12,
  loanPayday: "2026-01-01",
  ...terms,
});
const entries = [{ netWorthDate: "2026-01-01", netWorthAmt: -320000 }];
const nextDates = (terms, after, count) => {
  const dates = paymentDates(loan(terms), after);
  return Array.from({ length: count }, () => dates.next().value);
};

test("payment dates follow from any one of them", () => {
  assert.deepEqual(nextDates({ loanPayday: "2027-01-31" }, "2027-01-31", 3), ["2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.deepEqual(nextDates({ loanFrequency: 24, loanPayday: "2027-01-15" }, "2027-01-20", 3), ["2027-01-30", "2027-02-15", "2027-02-28"]);
  assert.deepEqual(nextDates({ loanFrequency: 26, loanPayday: "2027-01-08" }, "2026-12-01", 3), ["2026-12-11", "2026-12-25", "2027-01-08"]);
  assert.deepEqual(nextDates({ loanFrequency: 52, loanPayday: "2027-01-08" }, "2027-01-08", 1), ["2027-01-15"]);
});

test("each payment since the latest entry adds its interest and comes off", () => {
  assert.equal(loanOwed(loan(), entries, "2025-12-31"), null);
  assert.equal(loanOwed(loan(), entries, "2026-01-31"), 320000);
  assert.equal(loanOwed(loan(), entries, "2026-02-01"), 319442.15);
  assert.equal(loanOwed(loan(), entries, "2026-12-31"), 313740.95);
  assert.equal(loanOwed(loan(), entries, "2031-01-01"), 282310.66);
  assert.equal(loanOwed(loan({ loanKind: "variableMortgage" }), entries, "2031-01-01"), 283115.23);
  const checked = [...entries, { netWorthDate: "2026-06-15", netWorthAmt: -317000 }];
  assert.equal(loanOwed(loan(), checked, "2026-06-15"), 317000);
});

test("a loan ends at 0", () => {
  const small = [{ netWorthDate: "2026-01-01", netWorthAmt: -500 }];
  const terms = loan({ loanKind: "other", loanRate: 0, loanPayment: 300 });
  assert.equal(loanOwed(terms, small, "2026-02-01"), 200);
  assert.equal(loanOwed(terms, small, "2026-12-31"), 0);
});

test("a loan's terms are checked", () => {
  assert.deepEqual(loanFromBody({ ...loan(), netWorthCatName: "x" }, true), loan());
  assert.deepEqual(loanFromBody({ loanRate: 5 }, false), { loanRate: 5 });
  for (const bad of [
    { loanKind: "card" },
    { loanRate: -1 },
    { loanRate: 101 },
    { loanPayment: 0 },
    { loanFrequency: 4 },
    { loanPayday: "2026-02-30" },
    { loanPayday: undefined },
  ])
    assert.throws(() => loanFromBody(loan(bad), true), { status: 400 }, JSON.stringify(bad));
});
