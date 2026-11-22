// How the Portfolio page writes its numbers. Totals and gains are in CAD
// (the app's own `currencyFormatter`); a security's price and average cost
// are in its own currency, and a USD one says so ("US$231.50"). A value that
// isn't known (null) is a dash, never 0.
import { currencyFormatter } from "../../utils/common";

const DASH = "—";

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

/** An amount in CAD, or a dash when it isn't known */
export const formatCad = (value) =>
  value == null ? DASH : currencyFormatter.format(value);

/** An amount in CAD with its sign: "+$1,234.56" */
export const formatSignedCad = (value) =>
  value == null ? DASH : signedCadFormatter.format(value);

/** A price or cost in the security's own currency */
export const formatOwnCurrency = (value, currency = "CAD") =>
  value == null ? DASH : ownCurrencyFormatters[currency].format(value);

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
  value == null ? DASH : sharesFormatter.format(value);

/** The grid cell class for a gain or loss */
export const signClass = ({ value }) =>
  value > 0 ? "positive" : value < 0 ? "negative" : "";
