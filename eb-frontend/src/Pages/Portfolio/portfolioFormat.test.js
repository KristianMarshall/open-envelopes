import { afterEach, expect, test } from "vitest";
import {
  cadText,
  formatCad,
  formatOwnCurrency,
  formatPercent,
  formatRateDifference,
  formatShares,
  formatSignedCad,
  formatSignedOwnCurrency,
  sharesText,
  signedCadText,
} from "./portfolioFormat";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

test("a rate's difference from the day's close is signed, to one decimal", () => {
  expect(formatRateDifference(1.4184, 1.3975)).toBe("+1.5%");
  expect(formatRateDifference(1.35, 1.36071)).toBe("-0.8%");
  // Nothing when it rounds to 0.0%, or a rate isn't known
  expect(formatRateDifference(1.3384, 1.338304)).toBeNull();
  expect(formatRateDifference(1.35, null)).toBeNull();
  expect(formatRateDifference(null, 1.35)).toBeNull();
});

test("amounts and shares show while privacy mode is off; unknown is a dash", () => {
  expect(formatCad(1234.5)).toBe("$1,234.50");
  expect(formatSignedCad(12)).toBe("+$12.00");
  expect(formatShares(12.5)).toBe("12.5");
  expect(formatCad(null)).toBe("—");
});

test("privacy mode hides amounts and shares, not prices, percentages or dashes", () => {
  setPrivate(true);
  expect(formatCad(1234.5)).toBe("$••••");
  expect(formatSignedCad(-12)).toBe("$••••");
  expect(formatShares(12.5)).toBe("••••");
  expect(formatCad(null)).toBe("—");
  expect(formatOwnCurrency(231.5, "USD")).toBe("US$231.50");
  expect(formatPercent(0.0241)).toBe("+2.41%");
  // The grids' valueFormatters stay real, for copy, paste and export
  expect(cadText(1234.5)).toBe("$1,234.50");
  expect(signedCadText(-12)).toBe("-$12.00");
  expect(sharesText(12.5)).toBe("12.5");
});

test("a price's change has its sign and currency, to the cent", () => {
  expect(formatSignedOwnCurrency(0.245, "CAD")).toBe("+$0.25");
  expect(formatSignedOwnCurrency(-1.304, "USD")).toBe("-US$1.30");
  expect(formatSignedOwnCurrency(-0.001, "CAD")).toBe("$0.00");
});
