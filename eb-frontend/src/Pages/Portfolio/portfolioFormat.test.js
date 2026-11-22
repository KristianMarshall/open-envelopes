import { expect, test } from "vitest";
import { formatRateDifference } from "./portfolioFormat";

test("a rate's difference from the day's close is signed, to one decimal", () => {
  expect(formatRateDifference(1.4184, 1.3975)).toBe("+1.5%");
  expect(formatRateDifference(1.35, 1.36071)).toBe("-0.8%");
  // Nothing when it rounds to 0.0%, or a rate isn't known
  expect(formatRateDifference(1.3384, 1.338304)).toBeNull();
  expect(formatRateDifference(1.35, null)).toBeNull();
  expect(formatRateDifference(null, 1.35)).toBeNull();
});
