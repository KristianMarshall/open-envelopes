// Keeps the stored budgets of Budget Config's formula envelopes equal to what
// their formulas work out to. The grid evaluates every formula, so after a
// save that can change a result (a budget, a frequency, the pay) this reads the
// results back, compares each with the stored `categoryBudget` (to cents) and
// saves the ones that differ. Got Paid and the Dashboard read the stored
// number, which is why it can't be left to the grid's display.
//
//   const changes = settleBudgets(apiRef, options);        // the grid, at once
//   const { saved } = await saveBudgets(apiRef, changes, save); // the server
//
// `options` is `{ field, getRowId }` (the Budget column's field and the grid's
// row ID). A change is `{ before, after }`, the row as it was and with its new
// budget.
import { gridFormulaLookupSelector } from "#mui-x/dataGrid";
import { isFormula, roundCents } from "./budgetFormula";

// A result can change a row that another formula reads (a chain), and a row's
// Monthly is only read again once the row is a new object, so one pass may
// find more. More passes than a chain of envelopes can be long means a loop.
export const MAX_PASSES = 10;

/**
 * The formula rows whose result isn't their stored budget: `[{ row, value }]`
 * with the result rounded to cents. A result that is an error (a reference to
 * an envelope that was deleted, say) or not a number keeps the last stored
 * budget, as does a row that isn't saved yet.
 */
export function staleBudgets(rows, lookup, { field, getRowId }) {
  const stale = [];
  for (const row of rows) {
    if (row.header || row.newRow || !isFormula(row[field])) continue;
    const result = lookup[String(getRowId(row))]?.[field];
    if (result?.type !== "value" || !Number.isFinite(result.value)) continue;
    const value = roundCents(result.value);
    if (value !== row.categoryBudget) stale.push({ row, value });
  }
  return stale;
}

/**
 * Puts the new budgets into the grid, pass after pass until the results agree
 * with the rows, and returns what changed: `[{ before, after }]`, a row once
 * however many passes changed it. Throws "Circular reference" (with the grid
 * as it was) when they never agree.
 */
export function settleBudgets(apiRef, options) {
  const changes = new Map();
  for (let pass = 0; ; pass += 1) {
    const stale = staleBudgets(
      Array.from(apiRef.current.getRowModels().values()),
      gridFormulaLookupSelector(apiRef),
      options,
    );
    if (stale.length === 0) return [...changes.values()];
    if (pass === MAX_PASSES) {
      apiRef.current.updateRows([...changes.values()].map((c) => c.before));
      throw new Error("Circular reference");
    }
    const updates = stale.map(({ row, value }) => {
      const id = options.getRowId(row);
      const change = changes.get(id) ?? { before: row };
      change.after = { ...row, categoryBudget: value };
      changes.set(id, change);
      return change.after;
    });
    apiRef.current.updateRows(updates);
  }
}

/**
 * Saves each change with `save(row)`, one request per row, in parallel. A row
 * that couldn't be saved goes back to its stored budget in the grid (it is
 * worked out again the next time Budget Config opens). Resolves to
 * `{ saved, failed }`, both lists of changes.
 */
export async function saveBudgets(apiRef, changes, save) {
  const results = await Promise.allSettled(
    changes.map((change) => save(change.after)),
  );
  const saved = changes.filter(
    (_, index) => results[index].status === "fulfilled",
  );
  const failed = changes.filter(
    (_, index) => results[index].status === "rejected",
  );
  if (failed.length > 0)
    apiRef.current.updateRows(failed.map((change) => change.before));
  return { saved, failed };
}
