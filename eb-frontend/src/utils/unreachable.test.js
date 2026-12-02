import { describe, expect, test } from "vitest";
import ApiError from "./ApiError";
import { UNREACHABLE, isUnreachable, isUnreachableAnswer, reconnectDelay, unreachableText } from "./unreachable";

describe("isUnreachableAnswer", () => {
  test("a proxy's 502, 503 or 504 (HTML, so no JSON) can't reach the backend", () => {
    expect(isUnreachableAnswer(502, null)).toBe(true);
    expect(isUnreachableAnswer(503, null)).toBe(true);
    expect(isUnreachableAnswer(504, null)).toBe(true);
    expect(isUnreachableAnswer(502, { message: "Bad gateway" })).toBe(true);
  });

  test("the backend's own 503 (a restore under way) keeps its message", () => {
    expect(isUnreachableAnswer(503, { error: "A backup is being restored." })).toBe(false);
  });

  test("other statuses are the backend's answers", () => {
    expect(isUnreachableAnswer(500, null)).toBe(false);
    expect(isUnreachableAnswer(400, { error: "Invalid ID" })).toBe(false);
    expect(isUnreachableAnswer(401, null)).toBe(false);
    expect(isUnreachableAnswer(200, null)).toBe(false);
  });
});

describe("unreachableText", () => {
  test("says the device is offline when the browser knows it", () => {
    expect(unreachableText(false)).toMatch(/^This device is offline/);
  });

  test("otherwise says what to check", () => {
    expect(unreachableText(true)).toMatch(/^Can't reach the budget's server/);
    expect(unreachableText(undefined)).toMatch(/Docker/);
  });
});

test("isUnreachable is true only for the unreachable error", () => {
  expect(isUnreachable(new ApiError(0, "x", UNREACHABLE))).toBe(true);
  expect(isUnreachable(new ApiError(500, "x"))).toBe(false);
  expect(isUnreachable(new TypeError("Failed to fetch"))).toBe(false);
  expect(isUnreachable(undefined)).toBe(false);
});

test("the stream is reopened after 2, 4 and 8 seconds, then every 15", () => {
  expect([0, 1, 2, 3, 4, 20].map(reconnectDelay)).toEqual([2000, 4000, 8000, 15000, 15000, 15000]);
});
