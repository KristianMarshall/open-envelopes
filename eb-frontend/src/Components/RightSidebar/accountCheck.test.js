import { DateTime } from "luxon";
import { expect, test } from "vitest";
import {
  checkedText,
  differenceOf,
  findCleared,
  isCheckOld,
} from "./accountCheck";

const today = DateTime.fromISO("2026-12-31T21:30");

test("says how long ago an account was checked", () => {
  const texts = {
    "2026-12-31": "Checked today",
    // The other side of midnight UTC can be a day ahead
    "2027-01-01": "Checked today",
    "2026-12-30": "Checked yesterday",
    "2026-12-28": "Checked 3 days ago",
    "2026-12-17": "Checked 2 weeks ago",
    "2026-11-16": "Checked 6 weeks ago",
    "2026-10-31": "Checked 2 months ago",
    "2026-01-02": "Checked 11 months ago",
    "2025-12-31": "Checked over a year ago",
  };
  for (const [date, text] of Object.entries(texts))
    expect(checkedText(date, today), date).toBe(text);
  expect(checkedText(null, today)).toBe("Not checked yet");
});

test("a check is old after 30 days, and one never made isn't", () => {
  expect(isCheckOld("2026-12-01", today)).toBe(false);
  expect(isCheckOld("2026-11-30", today)).toBe(true);
  expect(isCheckOld(null, today)).toBe(false);
});

test("the difference is what the bank has more, to the cent", () => {
  expect(differenceOf(-1043.11, -990.71)).toBe(-52.4);
  expect(differenceOf(0.3, 0.1 + 0.2)).toBe(0);
});

const pending = (transactionID, transactionAmt) => ({
  transactionID,
  transactionAmt,
});

test("a pending transaction for the difference explains it, the oldest first", () => {
  const rows = [pending(3, -52.4), pending(2, -10), pending(1, -52.4)];
  expect(findCleared(rows, -52.4)).toEqual([rows[2]]);
  expect(findCleared(rows, 52.4)).toEqual([]);
  expect(findCleared(rows, 0)).toEqual([]);
});

test("all the pending ones explain it when they add up to it", () => {
  const rows = [pending(3, -0.1), pending(2, -0.2)];
  expect(findCleared(rows, -0.3)).toEqual(rows);
  expect(findCleared(rows, -0.4)).toEqual([]);
  expect(findCleared([], -0.4)).toEqual([]);
});
