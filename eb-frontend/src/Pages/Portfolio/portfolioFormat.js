// Portfolio amounts are CAD unless a field explicitly says native currency.
import { currencyFormatter } from "../../utils/common";

const ownCurrency = {
  CAD: new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }),
  USD: new Intl.NumberFormat("en-CA", { style: "currency", currency: "USD" }),
};
const percent = new Intl.NumberFormat("en-CA", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});
const shares = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 6 });
const signedCad = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  signDisplay: "exceptZero",
});

export const formatCad = (value) =>
  value == null ? "—" : currencyFormatter.format(value);
export const formatSignedCad = (value) =>
  value == null ? "Unconverted" : signedCad.format(value);
export const formatOwnCurrency = (value, currency = "CAD") =>
  value == null ? "—" : (ownCurrency[currency] ?? ownCurrency.CAD).format(value);
export const formatPercent = (value) =>
  value == null ? "—" : percent.format(value / 100);
export const formatShares = (value) =>
  value == null ? "—" : shares.format(value);
export const signedCurrencyColour = (value) =>
  value > 0 ? "success.main" : value < 0 ? "error.main" : "text.primary";
