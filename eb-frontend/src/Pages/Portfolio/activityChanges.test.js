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
  activityAmountManual: 0,
  activityMemo: null,
  securitySymbol: "XEQT.TO",
};

test("only the fields that changed are sent", () => {
  const changes = activityChanges({ ...original, activityMemo: "Top-up" }, original);
  expect(changes).toEqual({ activityID: 7, activityMemo: "Top-up" });
});

test("a date the date picker made equals the same saved date", () => {
  const changes = activityChanges(
    { ...original, activityDate: DateTime.fromISO("2022-09-07") },
    original,
  );
  expect(hasChanges(changes)).toBe(false);
});

test("an emptied cell clears the field", () => {
  const changes = activityChanges(
    { ...original, activityMemo: "", activityBookingDate: undefined },
    { ...original, activityMemo: "x" },
  );
  expect(changes).toEqual({ activityID: 7, activityMemo: null });
});

test("changing the shares leaves the amount to the server", () => {
  const changes = activityChanges({ ...original, activityQuantity: 100 }, original);
  expect(changes).toEqual({ activityID: 7, activityQuantity: 100 });
});

test("a typed amount gets its type's sign", () => {
  expect(activityChanges({ ...original, activityAmount: 3600 }, original)).toEqual({
    activityID: 7,
    activityAmount: -3600,
  });
  // Typing the amount the buy already has changes nothing
  expect(hasChanges(activityChanges({ ...original, activityAmount: 3615 }, original))).toBe(false);
});

test("a cleared amount is sent as null, to be worked out again", () => {
  const typed = { ...original, activityAmount: -3600, activityAmountManual: 1 };
  expect(activityChanges({ ...typed, activityAmount: "" }, typed)).toEqual({
    activityID: 7,
    activityAmount: null,
  });
});
