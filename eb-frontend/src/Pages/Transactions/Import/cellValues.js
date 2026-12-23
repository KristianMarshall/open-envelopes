// Reads the dates and amounts in a bank file's cells. Pure.
import { DateTime } from "luxon";

const isoDate = (year, month, day) => {
  const fullYear = year < 100 ? 2000 + year : year;
  const date = DateTime.utc(fullYear, month, day);
  return date.isValid && fullYear >= 1970 && fullYear < 2100
    ? date.toISODate()
    : null;
};

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const monthNumber = (name) =>
  MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;

// 12/31/2026 or 31/12/26: which number is the day can't be seen from one date
const NUMERIC = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/;

const withoutTime = (text) => text.trim().replace(/[T ]\d{1,2}:\d{2}.*$/, "");

/** Whether a cell is a date like 12/31/2026, whose order has to be known */
export const isNumericDate = (text) => NUMERIC.test(withoutTime(text));

/**
 * Reads a cell's date.
 *
 * @param {string} text - 2026-12-31, 20261231, 12/31/2026, 31-Dec-2026,
 *   Dec 31, 2026 and the like, with or without a time
 * @param {boolean} dayFirst - 31/12/2026 rather than 12/31/2026
 * @returns {string|null} yyyy-MM-dd, or null when it isn't a date
 */
export function parseFileDate(text, dayFirst) {
  const value = withoutTime(text);
  let match = value.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);
  match ??= value.match(/^((?:19|20)\d{2})(\d{2})(\d{2})$/);
  if (match) return isoDate(...match.slice(1).map(Number));

  match = value.match(NUMERIC);
  if (match) {
    const [first, second, year] = match.slice(1).map(Number);
    return dayFirst
      ? isoDate(year, second, first)
      : isoDate(year, first, second);
  }

  match = value.match(/^(\d{1,2})[ -]([a-z]{3,9})\.?,?[ -](\d{4}|\d{2})$/i);
  if (match)
    return isoDate(Number(match[3]), monthNumber(match[2]), Number(match[1]));
  match = value.match(/^([a-z]{3,9})\.? (\d{1,2}),? (\d{4})$/i);
  if (match)
    return isoDate(Number(match[3]), monthNumber(match[1]), Number(match[2]));
  return null;
}

/**
 * Reads a cell's amount: $1,234.50, -12, 12.00-, (12.00).
 *
 * @returns {number|null} null when it isn't one, or has a decimal comma
 */
export function parseFileAmount(text) {
  let value = text.replace(/[$\s\u00a0]|CAD|USD/gi, "").replace("\u2212", "-");
  const negative = /^\(.*\)$|^-|-$/.test(value);
  value = value.replace(/^\((.*)\)$/, "$1").replace(/^[+-]|-$/g, "");
  if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?$/.test(value) || !/\d/.test(value))
    return null;
  const amount = Math.round(Number(value.replaceAll(",", "")) * 100) / 100;
  return negative && amount !== 0 ? -amount : amount;
}

/** Whether a cell is an amount with a decimal comma: 12,50 or 1.234,50 */
export const hasDecimalComma = (text) =>
  /^[-(]?[$\s]*\d{1,3}([.\s\u00a0]?\d{3})*,\d{1,2}[)-]?$/.test(text.trim());
