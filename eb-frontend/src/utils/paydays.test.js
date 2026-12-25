import { expect, test } from "vitest";
import { DateTime } from "luxon";
import {
  extraMonths,
  extraPaydayOn,
  isPaySetUp,
  keepFromExtra,
  keepUntilExtra,
  monthlyPay,
  nextPaydays,
  paydaysBefore,
  paydaysBetween,
} from "./paydays";

const day = (text) => DateTime.fromISO(text);
const texts = (days) => days.map((one) => one.toISODate());
const biWeekly = {
  categoryBudget: 2000,
  timeOpLength: 26,
  payDate: "2026-12-24",
  payBonus: 0,
};
const weekly = { ...biWeekly, timeOpLength: 52 };
const semi = { ...biWeekly, timeOpLength: 24 };
const monthly = { ...biWeekly, timeOpLength: 12 };

test("the monthly income is the average, or the usual paycheques with a bonus", () => {
  expect(monthlyPay(biWeekly)).toBe(4333.33);
  expect(monthlyPay({ ...biWeekly, payBonus: 1 })).toBe(4000);
  expect(monthlyPay({ ...weekly, payBonus: 1 })).toBe(8000);
  // Every month has the same number of these
  expect(monthlyPay({ ...semi, payBonus: 1 })).toBe(4000);
  expect(monthlyPay({ ...monthly, payBonus: 1 })).toBe(2000);
  expect(monthlyPay({ ...biWeekly, categoryBudget: "" })).toBe(0);
});

test("the pay is set up with an amount, how often, and a payday where they are tracked", () => {
  expect(isPaySetUp(biWeekly)).toBe(true);
  expect(isPaySetUp({ ...biWeekly, payDate: null })).toBe(false);
  expect(isPaySetUp({ ...biWeekly, categoryBudget: 0 })).toBe(false);
  expect(isPaySetUp({ ...biWeekly, timeOpLength: 0 })).toBe(false);
  // Yearly pay has no payday to put in
  expect(isPaySetUp({ ...biWeekly, timeOpLength: 1, payDate: null })).toBe(true);
});

test("the next paydays, today's included", () => {
  const from = (pay, today) => texts(nextPaydays(pay, 3, day(today)));
  expect(from(biWeekly, "2026-12-24")).toEqual(["2026-12-24", "2027-01-07", "2027-01-21"]);
  expect(from(biWeekly, "2026-12-25")).toEqual(["2027-01-07", "2027-01-21", "2027-02-04"]);
  // A payday that is still to come counts backwards too
  expect(from(biWeekly, "2026-12-01")).toEqual(["2026-12-10", "2026-12-24", "2027-01-07"]);
  expect(from(weekly, "2026-12-25")).toEqual(["2026-12-31", "2027-01-07", "2027-01-14"]);
  expect(from(semi, "2027-02-10")).toEqual(["2027-02-15", "2027-02-28", "2027-03-15"]);
  expect(from({ ...semi, payDate: "2027-01-01" }, "2027-02-10")).toEqual(["2027-02-15", "2027-03-01", "2027-03-15"]);
  expect(from({ ...monthly, payDate: "2026-12-31" }, "2027-02-10")).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
  expect(from({ ...biWeekly, payDate: null }, "2027-02-10")).toEqual([]);
  expect(from({ ...biWeekly, timeOpLength: 1 }, "2027-02-10")).toEqual([]);
});

test("a clock change doesn't move a payday", () => {
  const year = paydaysBetween(biWeekly, day("2027-01-01"), day("2027-12-31"));
  expect(year).toHaveLength(26);
  expect(year.every((one) => one.weekday === 4 && one.hour === 0)).toBe(true);
});

test("the months with a third paycheque", () => {
  const months = extraMonths(biWeekly, day("2026-12-24"));
  expect(months.map(({ days }) => texts(days))).toEqual([
    ["2027-04-01", "2027-04-15", "2027-04-29"],
    ["2027-09-02", "2027-09-16", "2027-09-30"],
  ]);
  // This month's until its extra payday has passed
  expect(extraMonths(biWeekly, day("2027-04-29"))[0].month.month).toBe(4);
  expect(extraMonths(biWeekly, day("2027-04-30"))[0].month.month).toBe(9);
  expect(extraMonths(weekly, day("2026-12-24")).map(({ month }) => month.month)).toEqual([12, 4, 7, 9]);
  expect(extraMonths(semi, day("2026-12-24"))).toEqual([]);
});

test("a paycheque is its month's extra one, also a day early", () => {
  const on = (date) => extraPaydayOn(biWeekly, date)?.toISODate();
  expect(on("2027-04-15")).toBeUndefined();
  expect(on("2027-04-29")).toBe("2027-04-29");
  expect(on("2027-04-28")).toBe("2027-04-29");
  expect(on("2027-04-30")).toBe("2027-04-29");
  // Entered in the next month, whose envelopes it can fill
  expect(on("2027-05-01")).toBeUndefined();
  expect(extraPaydayOn({ ...biWeekly, payDate: null }, "2027-04-29")).toBeNull();
  expect(extraPaydayOn(semi, "2027-01-31")).toBeNull();
});

test("the next month's first payday, come early, isn't an extra one", () => {
  // Paid December 31 for January 1: December had the 4th and 18th
  const pay = { ...biWeekly, payDate: "2026-12-18" };
  expect(extraPaydayOn(pay, "2026-12-31")).toBeNull();
});

test("what the months until the next extra paycheque need", () => {
  // April 29 to September 30: five months, each $200 over two paycheques
  const { amount, until } = keepFromExtra(biWeekly, day("2027-04-29"), 4200);
  expect(amount).toBe(1000);
  expect(until.toISODate()).toBe("2027-09-30");
  expect(keepFromExtra(biWeekly, day("2027-04-29"), 3950).amount).toBe(0);
  const now = keepUntilExtra(biWeekly, 4200, day("2026-12-24"));
  expect(now.amount).toBe(800);
  expect(now.until.toISODate()).toBe("2027-04-29");
});

test("paydays before the current one this month, from the first one tracked", () => {
  expect(paydaysBefore(biWeekly, "2027-04-14")).toBe(0);
  expect(paydaysBefore(biWeekly, "2027-04-15")).toBe(1);
  expect(paydaysBefore(biWeekly, "2027-04-30")).toBe(2);
  expect(paydaysBefore({ ...biWeekly, payDate: "2027-04-15" }, "2027-04-29")).toBe(1);
  expect(paydaysBefore({ ...biWeekly, payDate: "2027-04-29" }, "2027-04-15")).toBe(0);
  expect(paydaysBefore({ ...biWeekly, payDate: null }, "2027-04-29")).toBe(0);
  expect(paydaysBefore(semi, "2027-02-28")).toBe(1);
  expect(paydaysBefore(monthly, "2027-02-28")).toBe(0);
});
