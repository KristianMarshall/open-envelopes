import FormulaParser from "fast-formula-parser";

const parser = new FormulaParser();

/**
 * The number an amount typed outside a grid holds, rounded to cents: a plain
 * number ("-12.5", "$1,200") or a formula ("=-20-5.5", as the grid's amount
 * cell takes). NaN when it is neither.
 *
 * @param {string} text
 * @returns {number}
 */
export function parseAmount(text) {
  const trimmed = String(text ?? "").trim();
  if (trimmed === "") return NaN;
  let value;
  if (trimmed[0] === "=") {
    try {
      value = parser.parse(trimmed.slice(1));
    } catch {
      return NaN;
    }
  } else value = Number(trimmed.replace(/[$,]/g, ""));
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value * 100) / 100
    : NaN;
}
