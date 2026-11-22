// How the Portfolio page writes its numbers. Totals and gains are in CAD
// (the app's own `currencyFormatter`); a security's price and average cost
// are in its own currency, and a USD one says so ("US$231.50").

const moneyFormatters = {
  CAD: new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }),
  USD: new Intl.NumberFormat("en-CA", { style: "currency", currency: "USD" }),
};

/** A price or cost in the security's own currency */
export const formatOwnCurrency = (value, currency = "CAD") =>
  value === undefined || value === null
    ? ""
    : moneyFormatters[currency].format(value);

const percentFormatter = new Intl.NumberFormat("en-CA", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

/** A change as a percentage with its sign: "+2.41%", "-0.85%" */
export const formatPercent = (value) =>
  value === undefined || value === null
    ? ""
    : percentFormatter.format(value / 100);

const sharesFormatter = new Intl.NumberFormat("en-CA", {
  maximumFractionDigits: 6,
});

/** A number of shares, fractions kept ("12.5") */
export const formatShares = (value) =>
  value === undefined || value === null ? "" : sharesFormatter.format(value);

/** An amount in CAD with its sign: "+$1,234.56" */
const signedFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  signDisplay: "exceptZero",
});
export const formatSignedCad = (value) => signedFormatter.format(value);
