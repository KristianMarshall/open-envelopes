import { DateTime } from "luxon";
import { expect, test } from "vitest";
import { activityChanges, hasChanges } from "./activityChanges";

const original = {
  activityID: 7,
  portfolioAccountID: 1,
  activityDate: "2022-09-07",
  activityType: "buy",
  securityID: 1,
  activityQuantity: 150,
  activityPrice: 24.1,
  activityAmount: -3615,
  activityMemo: null,
  securitySymbol: "XEQT.TO",
};

test("only the fields that changed are sent", () => {
  const changes = activityChanges(
    { ...original, activityMemo: "Top-up" },
    original,
    "CAD",
  );
  expect(changes).toEqual({ activityID: 7, activityMemo: "Top-up" });
});

test("a date the date picker made equals the same saved date", () => {
  const changes = activityChanges(
    { ...original, activityDate: DateTime.fromISO("2022-09-07") },
    original,
    "CAD",
  );
  expect(hasChanges(changes)).toBe(false);
});

test("an emptied cell clears the field", () => {
  const changes = activityChanges(
    { ...original, activityMemo: "", activityBookingDate: undefined },
    { ...original, activityMemo: "x" },
    "CAD",
  );
  expect(changes).toEqual({ activityID: 7, activityMemo: null });
});

test("a CAD amount is worked out again when its inputs change", () => {
  const changes = activityChanges(
    { ...original, activityQuantity: 100 },
    original,
    "CAD",
  );
  expect(changes).toEqual({
    activityID: 7,
    activityQuantity: 100,
    activityAmount: null,
  });
});

test("a USD amount, which the broker booked, is kept", () => {
  const changes = activityChanges(
    { ...original, activityQuantity: 100 },
    original,
    "USD",
  );
  expect(changes).toEqual({ activityID: 7, activityQuantity: 100 });
});

test("an amount the user changed too is sent as typed", () => {
  const changes = activityChanges(
    { ...original, activityQuantity: 100, activityAmount: -2410 },
    original,
    "CAD",
  );
  expect(changes.activityAmount).toBe(-2410);
});
