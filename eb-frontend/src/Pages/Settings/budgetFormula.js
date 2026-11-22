// Budget Config's formulas, the parts that need no grid. A budget is stored as
// two columns: `categoryBudget`, the number everything else reads (Got Paid,
// the Dashboard, the Monthly column), and `categoryBudgetFormula`, the text
// the user typed (`=12.99*1.13`) or null for a plain number. The browser works
// the formula out and saves the result in `categoryBudget`; the backend never
// evaluates one.
import { currencyFormatter } from "../../utils/common";

/** A cell holds a formula when its text starts with `=`. */
export const isFormula = (value) =>
  typeof value === "string" && value.startsWith("=");

// Ranges (`B2:B5`) are stored by view position, so sorting, adding or moving
// an envelope would change what they add up; a reference to one cell is stored
// by the envelope's row ID and is safe
const POSITIONAL = /\b(RANGE_REF|COLUMN_VALUES|ROW_POSITION|ANCHOR|FIXED)\b/;

/**
 * A message for the user when a (stored, canonical) formula uses something
 * Budget Config doesn't keep, else undefined.
 */
export function unsupportedFormulaPart(source) {
  return POSITIONAL.test(source)
    ? "Ranges such as B2:B5 are not supported: refer to each envelope, as in =B2+B3."
    : undefined;
}

/**
 * A message for the user when a budget's formula text can't be saved: not a
 * formula at all (`'=5`, which the grid keeps as text), an `=` with nothing
 * after it, or a range (see above). Else undefined.
 */
export function formulaProblem(source) {
  if (!isFormula(source))
    return "A budget is a number, or a formula that starts with =.";
  if (source.slice(1).trim() === "")
    return "Type a formula after the =, or a number.";
  return unsupportedFormulaPart(source);
}

/** Budgets are DECIMAL(8, 2): the stored number is the result rounded to cents. */
export const roundCents = (value) => Math.round(value * 100) / 100;

/**
 * The budget a typed plain value holds, rounded to cents ("1200", "$1,200.50",
 * "-5"), or null when it is empty or not a number. Never NaN: the grid's
 * editor shows what its parser returns, and a NaN would stay on screen as
 * "NaN" while each backspace parsed what is left to NaN again.
 */
export function parseBudgetText(text) {
  const trimmed = String(text ?? "")
    .trim()
    .replace(/[$,]/g, "");
  const number = trimmed === "" ? NaN : Number(trimmed);
  return Number.isFinite(number) ? roundCents(number) : null;
}

/**
 * The budget fields that the phone dialog's Budget text sets, given the
 * envelope's stored formula (if any):
 * - `{}`: the stored formula, unchanged;
 * - `{ categoryBudgetFormula }`: a formula typed, which the page works out;
 * - `{ categoryBudget, categoryBudgetFormula: null }`: a number (empty is 0),
 *   which replaces a formula, as in the grid;
 * - null: neither a number nor a formula.
 */
export function budgetFromField(text, storedFormula) {
  const trimmed = String(text ?? "").trim();
  if (isFormula(trimmed))
    return trimmed === storedFormula?.trim()
      ? {}
      : { categoryBudgetFormula: trimmed };
  const number = trimmed === "" ? 0 : parseBudgetText(trimmed);
  return number === null
    ? null
    : { categoryBudget: number, categoryBudgetFormula: null };
}

/**
 * What a Budget cell shows: a number as currency, text as it is (a formula
 * that refers to a name works out to text, and is refused when saved) and
 * nothing for anything else. Never "$NaN".
 */
export function formatBudget(value) {
  if (Number.isFinite(value)) return currencyFormatter.format(value);
  return typeof value === "string" ? value : "";
}

/**
 * The number to save for a formula's result (`gridCellFormulaResultSelector`:
 * `{ type: "value", value }` or `{ type: "error", code, message }`). Throws an
 * Error with a message for the user when the formula has no usable number: a
 * circular reference (#CYCLE!), a division by zero (#DIV/0!), a reference to
 * an envelope that's gone (#REF!), or a result that isn't a number.
 */
export function budgetFromFormulaResult(result) {
  if (result?.type === "error")
    throw new Error(`Formula error ${result.code}: ${result.message}`);
  if (typeof result?.value !== "number" || !Number.isFinite(result.value))
    throw new Error("The formula must work out to a number.");
  return roundCents(result.value);
}

/**
 * The functions a budget formula can call besides the built-in ones: the pay
 * as saved in Budget Config's sidebar. `paycheque` is the Avg Paycheque and
 * `monthlyIncome` that pay as a monthly amount. The grid works a formula out
 * again only when a function is a new object, so make these anew when the pay
 * changes and not otherwise.
 */
export function payFunctions({ paycheque, monthlyIncome }) {
  const constant = (name, value, description) => ({
    name,
    minArgs: 0,
    maxArgs: 0,
    apply: () => value,
    signature: `${name}()`,
    description,
  });
  return {
    PAYCHECK: constant("PAYCHECK", paycheque, "The average paycheque."),
    INCOME: constant("INCOME", monthlyIncome, "The monthly income."),
  };
}
