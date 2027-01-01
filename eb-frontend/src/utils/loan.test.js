// The loan rules; the server's copy has the same amounts in
// eb-backend/test/loan.test.js
import { expect, test } from "vitest";
import { loanPayoff, loanStatus, paymentDates } from "./loan";

const loan = (terms) => ({
  loanKind: "fixedMortgage",
  loanRate: 4.79,
  loanPayment: 1822.62,
  loanFrequency: 12,
  loanPayday: "2026-01-01",
  ...terms,
});
const entries = [{ netWorthDate: "2026-01-01", netWorthAmt: -320000 }];
const owed = (terms, date, from = entries) => loanStatus(loan(terms), from, date)?.owed;
const nextDates = (terms, after, count) => {
  const dates = paymentDates(loan(terms), after);
  return Array.from({ length: count }, () => dates.next().value);
};

test("payment dates follow from any one of them", () => {
  expect(nextDates({ loanPayday: "2027-06-01" }, "2026-10-01", 2)).toEqual(["2026-11-01", "2026-12-01"]);
  // The 31st is a short month's last day
  expect(nextDates({ loanPayday: "2027-01-31" }, "2027-01-31", 3)).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
  expect(nextDates({ loanFrequency: 24, loanPayday: "2027-01-15" }, "2027-01-20", 3)).toEqual(["2027-01-30", "2027-02-15", "2027-02-28"]);
  expect(nextDates({ loanFrequency: 26, loanPayday: "2027-01-08" }, "2026-12-01", 3)).toEqual(["2026-12-11", "2026-12-25", "2027-01-08"]);
  expect(nextDates({ loanFrequency: 52, loanPayday: "2027-01-08" }, "2027-01-08", 1)).toEqual(["2027-01-15"]);
});

test("each payment since the entry adds its interest and comes off", () => {
  expect(loanStatus(loan(), entries, "2025-12-31")).toBeNull();
  // The payment on the entry's own day is in it already
  expect(loanStatus(loan(), entries, "2026-01-31")).toEqual({ owed: 320000, checkedDate: "2026-01-01", lastPayment: null });
  expect(loanStatus(loan(), entries, "2026-02-01")).toEqual({
    owed: 319442.15,
    checkedDate: "2026-01-01",
    lastPayment: { date: "2026-02-01", interest: 1264.77, principal: 557.85 },
  });
  expect(owed({}, "2026-12-31")).toBe(313740.95);
  expect(owed({}, "2031-01-01")).toBe(282310.66);
  // Interest added monthly instead of twice a year comes to more
  expect(owed({ loanKind: "variableMortgage" }, "2031-01-01")).toBe(283115.23);
});

test("a newer entry takes over, and nothing is left below 0", () => {
  const checked = [...entries, { netWorthDate: "2026-06-15", netWorthAmt: -317000 }];
  expect(owed({}, "2026-06-14", checked)).toBe(owed({}, "2026-06-14"));
  expect(owed({}, "2026-06-15", checked)).toBe(317000);
  const small = [{ netWorthDate: "2026-01-01", netWorthAmt: -500 }];
  const terms = { loanKind: "other", loanRate: 0, loanPayment: 300 };
  expect(owed(terms, "2026-02-01", small)).toBe(200);
  expect(loanStatus(loan(terms), small, "2026-12-31")).toMatchObject({ owed: 0, lastPayment: { date: "2026-03-01", principal: 200 } });
});

test("the payoff matches a published mortgage example", () => {
  // $100,000 at 6% over 25 years is $639.81 a month in Canada
  const payoff = loanPayoff(loan({ loanRate: 6, loanPayment: 639.81 }), 100000, "2026-01-01");
  expect(payoff).toMatchObject({ payments: 300, date: "2051-01-01" });
});

test("paying extra ends sooner, and too small a payment never ends", () => {
  const now = loanPayoff(loan(), 320000, "2026-01-01");
  const more = loanPayoff(loan(), 320000, "2026-01-01", 100);
  expect(now.date).toBe("2051-02-01");
  expect(more.date).toBe("2048-09-01");
  expect(now.interest - more.interest).toBeCloseTo(24318.33, 2);
  expect(loanPayoff(loan({ loanPayment: 1200 }), 320000, "2026-01-01")).toBeNull();
});
