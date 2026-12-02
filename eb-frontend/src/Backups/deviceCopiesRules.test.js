import { afterAll, beforeAll, expect, test } from "vitest";
import { DateTime, Settings } from "luxon";
import { copiesAreStale, copiesToKeep, copyGroups, deviceLabel, deviceText, newestCopy } from "./deviceCopiesRules";

const zone = Settings.defaultZone;
beforeAll(() => {
  Settings.defaultZone = "America/Toronto";
});
afterAll(() => {
  Settings.defaultZone = zone;
});

// The server's backups, newest first, one a day back to Oct 1, then one a month
const nightly = (date) => ({ name: `budget-${date}-0302.sql.gz`, time: `${date}T08:02:00Z` });
const days = Array.from({ length: 62 }, (_, i) =>
  nightly(DateTime.fromISO("2026-12-01").minus({ days: i }).toISODate()),
);

test("a device keeps the newest, one a week older and one a month older", () => {
  expect(copiesToKeep(days)).toEqual([
    "budget-2026-12-01-0302.sql.gz",
    "budget-2026-11-24-0302.sql.gz",
    "budget-2026-11-01-0302.sql.gz",
  ]);
  // With only a few days of backups, only the newest
  expect(copiesToKeep(days.slice(0, 3))).toEqual(["budget-2026-12-01-0302.sql.gz"]);
  expect(copiesToKeep([])).toEqual([]);
  // A gap: the newest at least a week older, whatever its distance
  expect(copiesToKeep([days[0], days[20]])).toEqual(["budget-2026-12-01-0302.sql.gz", "budget-2026-11-11-0302.sql.gz"]);
});

test("a device is named by its browser and system", () => {
  expect(
    deviceLabel(
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
    ),
  ).toBe("Chrome on Android");
  expect(
    deviceLabel(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
    ),
  ).toBe("Edge on Windows");
  expect(
    deviceLabel(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    ),
  ).toBe("Safari on iOS");
  expect(deviceLabel("")).toBe("A browser");
});

const now = () => DateTime.fromISO("2026-12-01T15:00:00Z");

test("a device's line says its newest copy and how many it has", () => {
  const device = { files: ["budget-2026-11-24-0302.sql.gz", "budget-2026-12-01-0302.sql.gz"] };
  expect(deviceText(device, days, now())).toBe("Newest copy from today, 3:02 a.m. · 2 copies");
  expect(deviceText({ files: [] }, days, now())).toBe("No copies");
  // A copy the server no longer lists is dated by its name
  expect(newestCopy({ files: ["budget-2025-01-05-0302.sql.gz"] }, days)).toBe("2025-01-05T03:02:00.000-05:00");
});

test("the copies are stale when no device has one from the last week", () => {
  const fresh = { files: ["budget-2026-11-30-0302.sql.gz"] };
  const old = { files: ["budget-2026-11-20-0302.sql.gz"] };
  expect(copiesAreStale([old, fresh], days, now())).toBe(false);
  expect(copiesAreStale([old], days, now())).toBe(true);
  expect(copiesAreStale([], days, now())).toBe(true);
});

test("the unreachable screen lists this budget's copies first, then other budgets'", () => {
  const installs = [
    { installID: "old", files: ["budget-2026-01-01-0300.sql.gz"] },
    { installID: "now", files: ["budget-2026-12-01-0300.sql.gz"] },
  ];
  expect(copyGroups({ currentInstallID: "now", installs })).toEqual([
    { installID: "now", title: "This budget", files: ["budget-2026-12-01-0300.sql.gz"] },
    { installID: "old", title: "Another budget", files: ["budget-2026-01-01-0300.sql.gz"] },
  ]);
  // Copies made before the device recorded its budget
  expect(copyGroups({ currentInstallID: null, installs: [installs[0]] })[0].title).toBe("This budget");
  expect(copyGroups({ currentInstallID: null, installs }).map((group) => group.title)).toEqual(["A budget", "A budget"]);
  expect(copyGroups({ currentInstallID: "now", installs: [] })).toEqual([]);
});
