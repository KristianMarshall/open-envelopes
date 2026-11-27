import { expect, test } from "vitest";
import { isNewerVersion } from "./version";

test("a higher published version is newer, part by part as numbers", () => {
  expect(isNewerVersion("2.29.0", "2.28.0")).toBe(true);
  expect(isNewerVersion("2.10.0", "2.9.5")).toBe(true);
  expect(isNewerVersion("3.0.0", "2.99.99")).toBe(true);
});

test("the same or a lower version (a dev site ahead of master) is not", () => {
  expect(isNewerVersion("2.28.0", "2.28.0")).toBe(false);
  expect(isNewerVersion("2.27.9", "2.28.0")).toBe(false);
});

test("an unknown version shows nothing", () => {
  expect(isNewerVersion(null, "2.28.0")).toBe(false);
  expect(isNewerVersion("latest", "2.28.0")).toBe(false);
});
