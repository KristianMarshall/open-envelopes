// How the Portfolio page writes its numbers. Totals and gains are in CAD
// (the app's own `currencyFormatter`); a security's price and average cost
// are in its own currency, and a USD one says so ("US$231.50"). A value that
// isn't known (null) is a dash, never 0.
//
// Privacy mode (`Privacy/privacyMode.js`) hides amounts and share counts
// (`formatCad`, `formatSignedCad`, `formatShares`), not prices or
// percentages; a dash stays a dash. A grid's valueFormatter uses the real
// `cadText`, `signedCadText` and `sharesText` instead (copy, paste and export
// read it), and its cell hides the value (`MoneyCell`, `SharesCell`).
import {
  currencyFormatter,
  HIDDEN_AMOUNT,
} from "../../utils/common";
import { isPrivate } from "../../Privacy/privacyMode";

const DASH = "—";

/** A number of shares while privacy mode is on: not dollars, so no `$` */
export const HIDDEN_SHARES = "••••";

const ownCurrencyFormatters = {
  CAD: new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 4,
  }),
  USD: new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  }),
};

const percentFormatter = new Intl.NumberFormat("en-CA", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

const rateDifferenceFormatter = new Intl.NumberFormat("en-CA", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: "exceptZero",
});

const sharesFormatter = new Intl.NumberFormat("en-CA", {
  maximumFractionDigits: 6,
});

const signedCadFormatter = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  signDisplay: "exceptZero",
});

/** An amount in CAD, or a dash when it isn't known; always real */
export const cadText = (value) =>
  value == null ? DASH : currencyFormatter.format(value);

/** An amount in CAD with its sign: "+$1,234.56"; always real */
export const signedCadText = (value) =>
  value == null ? DASH : signedCadFormatter.format(value);

/** A number of shares, fractions kept ("12.5"); always real */
export const sharesText = (value) =>
  value == null ? DASH : sharesFormatter.format(value);

const unlessPrivate = (text, hidden) =>
  text === DASH || !isPrivate() ? text : hidden;

/** An amount in CAD, or a dash when it isn't known */
export const formatCad = (value) => unlessPrivate(cadText(value), HIDDEN_AMOUNT);

/** An amount in CAD with its sign: "+$1,234.56" */
export const formatSignedCad = (value) =>
  unlessPrivate(signedCadText(value), HIDDEN_AMOUNT);

/** A price or cost in the security's own currency */
export const formatOwnCurrency = (value, currency = "CAD") =>
  value == null ? DASH : ownCurrencyFormatters[currency].format(value);

/** A change in a price, with its sign: "+$0.25", "-US$1.30", "$0.00" */
export function formatSignedOwnCurrency(value, currency = "CAD") {
  const cents = Math.round(value * 100);
  const sign = cents > 0 ? "+" : cents < 0 ? "-" : "";
  return sign + ownCurrencyFormatters[currency].format(Math.abs(cents) / 100);
}

/** A change as a percentage with its sign; `fraction` is 0.0241 for "+2.41%" */
export const formatPercent = (fraction) =>
  fraction == null ? DASH : percentFormatter.format(fraction);

/**
 * How far a trade's rate is from the day's close, "+1.5%" (signed, one
 * decimal); null when either isn't known or the difference rounds to 0.0%
 */
export function formatRateDifference(rate, close) {
  if (rate == null || close == null) return null;
  const fraction = rate / close - 1;
  return Math.round(fraction * 1000) === 0
    ? null
    : rateDifferenceFormatter.format(fraction);
}

/** A number of shares, fractions kept ("12.5") */
export const formatShares = (value) =>
  unlessPrivate(sharesText(value), HIDDEN_SHARES);

/** The grid cell class for a gain or loss */
export const signClass = ({ value }) =>
  value > 0 ? "positive" : value < 0 ? "negative" : "";
