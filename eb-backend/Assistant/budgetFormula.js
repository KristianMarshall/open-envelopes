// Works out a budget formula the assistant writes, so the envelope's budget is
// right at once: the browser only does that while Budget Config is open (see
// docs/code/budget-formulas.md, "The assistant"). Budget Config works every
// formula out again when it opens, with the grid's own engine, which has the
// last word.
const FormulaParser = require("fast-formula-parser");
const ApiError = require("../utils/ApiError");

const PAY_CATEGORY_ID = 1; // Available to Budget: its budget is the pay

// Another envelope's Budget or Monthly cell, as Budget Config stores it
const REFERENCE =
  /REF\(\s*COLUMN\(\s*"(categoryBudgetFormula|monthlyBudget)"\s*\)\s*,\s*ROW\(\s*(\d+)\s*\)\s*\)/gi;
// Cell addresses, ranges and text: they mean something only in the grid
const GRID_ONLY = /["':!]|\$|\b[A-Z]{1,3}\d+\b(?!\()/i;

// The two the grid has and the parser doesn't
const numbers = (args) => args.map((arg) => Number(arg.value));
const parser = new FormulaParser({
  functions: {
    MIN: (...args) => Math.min(...numbers(args)),
    MAX: (...args) => Math.max(...numbers(args)),
  },
});

const referencedIDs = (formula) =>
  [...(formula ?? "").matchAll(REFERENCE)].map((match) => Number(match[2]));

// Whether working `formula` out needs the envelope's own budget
function needsItself(formula, ownID, byID) {
  const seen = new Set();
  const visit = (text) =>
    referencedIDs(text).some((id) => {
      if (id === ownID) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      return visit(byID.get(id)?.categoryBudgetFormula);
    });
  return visit(formula);
}

/**
 * The budget a formula works out to, rounded to cents.
 *
 * @param {string} formula - `=12.99*1.13`, with `INCOME()`, `PAYCHECK()` and
 *   other envelopes as `REF(COLUMN("categoryBudgetFormula"), ROW(<categoryID>))`
 * @param {object[]} envelopes - From getEnvelopes
 * @param {number} [ownID] - The envelope it is for, unless it is new
 * @throws {ApiError} 400 when it has no number for a result
 */
function budgetFromFormula(formula, envelopes, ownID) {
  if (!formula.startsWith("="))
    throw new ApiError(400, "A budget formula must start with =.");
  const byID = new Map(envelopes.map((one) => [one.categoryID, one]));
  if (ownID !== undefined && needsItself(formula, ownID, byID))
    throw new ApiError(400, "The formula depends on the envelope's own budget.");

  const pay = byID.get(PAY_CATEGORY_ID);
  const text = formula
    .slice(1)
    .replace(REFERENCE, (_match, column, id) => {
      const envelope = byID.get(Number(id));
      if (!envelope)
        throw new ApiError(400, `The formula refers to envelope ${id}, which doesn't exist.`);
      const monthly = column.toLowerCase() === "monthlybudget";
      return `(${(monthly ? envelope.monthlyBudget : envelope.categoryBudget) ?? 0})`;
    })
    .replace(/\bINCOME\(\s*\)/gi, `(${pay?.monthlyBudget ?? 0})`)
    .replace(/\bPAYCHECK\(\s*\)/gi, `(${pay?.categoryBudget ?? 0})`);
  if (GRID_ONLY.test(text))
    throw new ApiError(
      400,
      'The formula can use numbers, functions such as ROUND and MAX, INCOME(), PAYCHECK() and other envelopes as REF(COLUMN("categoryBudgetFormula"), ROW(<categoryID>)), not cell addresses or text.'
    );

  let result;
  try {
    result = parser.parse(text);
  } catch (_error) {
    throw new ApiError(400, `The formula can't be read: ${formula}`);
  }
  // A division by zero comes back as an error object
  if (typeof result !== "number" || !Number.isFinite(result))
    throw new ApiError(400, "The formula must work out to a number.");
  return Math.round(result * 100) / 100;
}

module.exports = { budgetFromFormula };
