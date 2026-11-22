// Budget Config's formulas, the parts that need no grid. A budget is stored as
// two columns: `categoryBudget`, the number everything else reads (Got Paid,
// the Dashboard, the Monthly column), and `categoryBudgetFormula`, the text
// the user typed (`=12.99*1.13`) or null for a plain number. The browser works
// the formula out and saves the result in `categoryBudget`; the backend never
// evaluates one.

/** A cell holds a formula when its text starts with `=`. */
export const isFormula = (value) =>
  typeof value === "string" && value.startsWith("=");

/** Budgets are DECIMAL(8, 2): the stored number is the result rounded to cents. */
export const roundCents = (value) => Math.round(value * 100) / 100;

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
