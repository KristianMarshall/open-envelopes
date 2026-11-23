import { DateTime, Settings } from "luxon";
import { afterAll, beforeAll, expect, test } from "vitest";
import {
  activityDateTime,
  dateFieldsFrom,
  timeText,
} from "./activityDateTime";

const zone = Settings.defaultZone;
beforeAll(() => {
  Settings.defaultZone = "America/Toronto";
});
afterAll(() => {
  Settings.defaultZone = zone;
});

const timed = {
  activityDate: "2022-09-08",
  activityFillTime: "2022-09-08T10:31:15-04:00",
};

test("a row's value is its fill time in its own zone, else its date", () => {
  const value = activityDateTime({
    activityDate: "2022-12-12",
    activityFillTime: "2022-12-12T14:02-08:00",
  });
  expect(value.toFormat("yyyy-MM-dd HH:mm")).toBe("2022-12-12 14:02");
  expect(activityDateTime({ activityDate: "2022-12-12" }).hour).toBe(0);
});

test("an unchanged value keeps the saved fields", () => {
  expect(dateFieldsFrom(activityDateTime(timed), timed)).toEqual(timed);
  const untimed = { activityDate: "2022-09-08" };
  expect(dateFieldsFrom(activityDateTime(untimed), untimed)).toEqual({
    activityDate: "2022-09-08",
    activityFillTime: null,
  });
});

test("a changed time is saved in the device's zone with that date's offset", () => {
  const winter = activityDateTime(timed).set({ month: 12, day: 1, hour: 11 });
  expect(dateFieldsFrom(winter, timed)).toEqual({
    activityDate: "2022-12-01",
    activityFillTime: "2022-12-01T11:31-05:00",
  });
});

test("12:00 AM means no time", () => {
  const midnight = DateTime.fromISO("2022-09-09T00:00:00");
  expect(dateFieldsFrom(midnight, timed)).toEqual({
    activityDate: "2022-09-09",
    activityFillTime: null,
  });
  expect(timeText(midnight)).toBe("");
  expect(timeText(activityDateTime(timed))).toBe("10:31 AM");
});

test("an invalid value goes through for the API to refuse", () => {
  const invalid = DateTime.invalid("typed");
  expect(dateFieldsFrom(invalid, timed)).toEqual({ activityDate: invalid });
  expect(dateFieldsFrom(null, timed)).toEqual({ activityDate: null });
});
