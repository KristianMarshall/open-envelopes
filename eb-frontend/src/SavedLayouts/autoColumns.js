// Columns the app shows or hides by itself (the grouped column on
// Transactions, the Account and optional columns of Portfolio Activity) go
// through `setAutoColumnVisibility`. MUI gives no reason with a visibility
// change, so this is how `useSavedGridLayout` knows it wasn't the user's, and
// the user's saved choice for the column wins over the app's.
import { gridRowGroupingModelSelector } from "#mui-x/dataGrid";
import { savedVisibility } from "./gridLayout";
import { readSaved } from "./storage";

// By the page's apiRef: the grids with a saved layout that are mounted
const grids = new WeakMap();

/** For useSavedGridLayout. Returns the function that stops tracking. */
export function trackAutoColumns(apiRef, layoutId) {
  grids.set(apiRef, { layoutId, automatic: false });
  return () => grids.delete(apiRef);
}

export const isAutoChange = (apiRef) => grids.get(apiRef)?.automatic === true;

/**
 * Shows or hides a column for the app's own reasons. A column rows are grouped
 * by always hides, since MUI's grouping column already shows it; otherwise a
 * choice the user saved wins over `visible`. MUI calls the change listeners
 * synchronously, so the flag is set for exactly this change.
 */
export function setAutoColumnVisibility(apiRef, field, visible) {
  const grid = grids.get(apiRef);
  const isGrouped = gridRowGroupingModelSelector(apiRef).includes(field);
  const choice = grid && savedVisibility(readSaved(grid.layoutId), field);
  if (grid) grid.automatic = true;
  apiRef.current.setColumnVisibility(field, !isGrouped && (choice ?? visible));
  if (grid) grid.automatic = false;
}
