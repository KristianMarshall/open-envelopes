// The activity grid's budget rows: the transactions of an account's funding
// envelope, shown as Deposits and Withdrawals. They have no `activityID`
// (their `gridRowID` is "budget-<transactionID>"), can't be edited here, and
// come only from the page's loader, so the grid (which keeps its own rows)
// takes them from there with `budgetRowUpdates`.

export const BUDGET_ROW_TOOLTIP = "From the budget. Edit it in Transactions.";

export const isBudgetRow = (row) => row.activityID == null;

const sameRow = (a, b) =>
  Object.keys({ ...a, ...b }).every((key) => a[key] === b[key]);

/**
 * What to give the grid's `updateRows` so its budget rows match the loader's:
 * added and changed ones, and `{ gridRowID, _action: "delete" }` for gone
 * ones. Typed rows (and the row being added or edited, which has an
 * `activityID`) are never touched.
 *
 * @param {object[]} gridRows - the grid's rows
 * @param {object[]} loaderRows - the loader's activities
 */
export function budgetRowUpdates(gridRows, loaderRows) {
  const current = new Map(
    gridRows.filter(isBudgetRow).map((row) => [row.gridRowID, row]),
  );
  const wanted = loaderRows.filter(isBudgetRow);
  const updates = wanted.filter(
    (row) => !current.has(row.gridRowID) || !sameRow(current.get(row.gridRowID), row),
  );
  const wantedIDs = new Set(wanted.map((row) => row.gridRowID));
  for (const id of current.keys())
    if (!wantedIDs.has(id)) updates.push({ gridRowID: id, _action: "delete" });
  return updates;
}
