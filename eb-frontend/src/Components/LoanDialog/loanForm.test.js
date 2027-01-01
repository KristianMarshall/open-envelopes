import { expect, test } from "vitest";
import { DateTime } from "luxon";
import { hasErrors, parseRate, readStatementDate, readTerms } from "./loanForm";

test("a rate is a percent from 0 to 100", () => {
  expect(parseRate("4.79")).toBe(4.79);
  expect(parseRate(" 5.125 % ")).toBe(5.125);
  expect(parseRate("0")).toBe(0);
  for (const text of ["", "%", "abc", "-1", "101"]) expect(parseRate(text)).toBeNaN();
});

test("the fields as a loan's columns, or what is missing", () => {
  const fields = { kind: "other", rate: "6.49", payment: "$385", frequency: 26, payday: DateTime.fromISO("2027-01-08") };
  const { terms, errors } = readTerms(fields);
  expect(terms).toEqual({ loanKind: "other", loanRate: 6.49, loanPayment: 385, loanFrequency: 26, loanPayday: "2027-01-08" });
  expect(hasErrors(errors)).toBe(false);
  const empty = readTerms({ kind: "", rate: "", payment: "0", frequency: 12, payday: null }).errors;
  expect(empty).toEqual({ kind: "Pick one", rate: "Enter a percent", payment: "Enter the payment", payday: "Pick a date" });
  expect(readTerms({ ...fields, payday: DateTime.fromISO("0002-01-08") }).errors.payday).toBe("Pick a date");
});

test("a balance is from today or earlier, and not before the latest entry", () => {
  const today = DateTime.now();
  expect(readStatementDate(today)).toEqual({ date: today.toISODate(), error: undefined });
  const day = DateTime.fromISO("2025-11-30");
  expect(readStatementDate(day)).toEqual({ date: "2025-11-30", error: undefined });
  expect(readStatementDate(day, "2025-11-30").date).toBe("2025-11-30");
  expect(readStatementDate(day, "2025-12-01")).toEqual({ date: null, error: "Pick Dec 1, 2025 or later" });
  expect(readStatementDate(today.plus({ days: 1 })).error).toBe("Pick today or earlier");
  expect(readStatementDate(null).error).toBe("Pick a date");
  expect(readStatementDate(DateTime.fromISO("0002-11-30")).error).toBe("Pick a date");
});
