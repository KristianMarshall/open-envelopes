import { expect, test } from "vitest";
import { pageMatches } from "./usePageMediaQuery";

test("down is below the breakpoint", () => {
  expect(pageMatches("down", 600, 599)).toBe(true);
  expect(pageMatches("down", 600, 600)).toBe(false);
});

test("up is from the breakpoint", () => {
  expect(pageMatches("up", 1050, 1050)).toBe(true);
  expect(pageMatches("up", 1050, 1049)).toBe(false);
});
