import { afterAll, beforeAll, expect, test } from "vitest";
import { DateTime, Settings } from "luxon";
import { backupFailureText, backupText, lastUpdateText, whenText } from "./updatesText";

const zone = Settings.defaultZone;
beforeAll(() => {
  Settings.defaultZone = "America/Toronto";
});
afterAll(() => {
  Settings.defaultZone = zone;
});

// Nov 27, 2026, 10 a.m. in Toronto
const now = () => DateTime.fromISO("2026-11-27T15:00:00Z");

test("times say today, yesterday or the date, in the browser's zone", () => {
  expect(whenText("2026-11-27T08:02:11Z", now())).toBe("today, 3:02 a.m.");
  expect(whenText("2026-11-27T04:30:00Z", now())).toBe("yesterday, 11:30 p.m.");
  expect(whenText("2026-11-20T20:15:00Z", now())).toBe("Nov 20, 3:15 p.m.");
  expect(whenText("2025-12-30T20:15:00Z", now())).toBe("Dec 30, 2025, 3:15 p.m.");
});

test("the last backup with how many are kept", () => {
  const last = { time: "2026-11-27T08:02:11Z", file: "budget.sql.gz", kept: 23 };
  expect(backupText({ last, error: null }, now())).toBe(
    "Last backup: today, 3:02 a.m. (23 kept in the budget's backups folder)",
  );
  expect(backupText({ last: { ...last, kept: null }, error: null }, now())).toBe("Last backup: today, 3:02 a.m.");
  expect(backupText({ last: null, error: { time: last.time, error: "x" } }, now())).toBeNull();
  expect(backupText(null, now())).toBeNull();
});

test("a failed backup warns only when it is newer than the last one", () => {
  const last = { time: "2026-11-26T08:00:00Z", file: "a.sql.gz", kept: 3 };
  const error = { time: "2026-11-27T08:00:00Z", error: "No space left on device" };
  expect(backupFailureText({ last, error }, now())).toBe("The backup today, 3:00 a.m. failed: No space left on device");
  expect(backupFailureText({ last: null, error }, now())).toBe("The backup today, 3:00 a.m. failed: No space left on device");
  expect(backupFailureText({ last: null, error: { ...error, error: null } }, now())).toBe(
    "The backup today, 3:00 a.m. failed.",
  );
  expect(backupFailureText({ last: { ...last, time: "2026-11-27T09:00:00Z" }, error }, now())).toBeNull();
  expect(backupFailureText({ last, error: null }, now())).toBeNull();
  expect(backupFailureText(null, now())).toBeNull();
});

test("the last automatic update: done, rolled back or needing help", () => {
  const update = { time: "2026-11-26T08:00:00Z", from: "2.28.0", to: "2.29.0", result: "updated", message: null };
  expect(lastUpdateText(update, now())).toBe("Updated to 2.29.0 yesterday");
  expect(lastUpdateText({ ...update, time: "2026-11-20T08:00:00Z" }, now())).toBe("Updated to 2.29.0 on Nov 20");
  expect(lastUpdateText({ ...update, result: "rolled-back" }, now())).toBe(
    "The update to 2.29.0 didn't start, so the budget went back to 2.28.0. See update.log in the budget's folder.",
  );
  expect(
    lastUpdateText(
      { ...update, result: "needs-help", message: "The update to 2.29.0 was skipped: the backup before it failed, so nothing changed." },
      now(),
    ),
  ).toBe(
    "The update to 2.29.0 was skipped: the backup before it failed, so nothing changed. See update.log in the budget's folder.",
  );
  expect(lastUpdateText({ ...update, result: "needs-help", message: null }, now())).toBe(
    "The update to 2.29.0 needs your help. See update.log in the budget's folder.",
  );
  expect(lastUpdateText({ ...update, from: "", to: "", result: "rolled-back" }, now())).toBe(
    "The update to a new version didn't start, so the budget went back to the version before. See update.log in the budget's folder.",
  );
  expect(lastUpdateText(null, now())).toBeNull();
});
