import { expect, test } from "vitest";
import { updateResult } from "./installUpdate";

const SINCE = "2026-11-28T15:00:00.000Z";
const last = (time, result = "updated") => ({ time, from: "2.31.0", to: "2.32.0", result, message: "" });

test("the update is done once the updater reports a result newer than the request", () => {
  expect(updateResult({ autoUpdate: { last: last("2026-11-28T15:03:10Z") } }, SINCE)).toMatchObject({
    result: "updated",
  });
  expect(
    updateResult({ autoUpdate: { last: last("2026-11-28T15:03:10Z", "rolled-back") } }, SINCE),
  ).toMatchObject({ result: "rolled-back" });
});

test("an older result, or none, means it is still running", () => {
  expect(updateResult({ autoUpdate: { last: last("2026-11-27T08:02:11Z") } }, SINCE)).toBeNull();
  expect(updateResult({ autoUpdate: { last: null } }, SINCE)).toBeNull();
  // The backend is back but the updater hasn't reported yet
  expect(updateResult({ autoUpdate: null }, SINCE)).toBeNull();
  expect(updateResult(undefined, SINCE)).toBeNull();
});
