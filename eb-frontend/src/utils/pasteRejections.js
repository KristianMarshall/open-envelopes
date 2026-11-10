// How a `pastedValueParser` says "this value doesn't apply". The grid skips a
// cell whose parser returns `undefined`, without telling anyone. Parsers call
// `rejectPastedValue(colDef, reason)` (which returns `undefined`, so they can
// `return rejectPastedValue(...)`), and `useGridBulkEdit` (src/MuiX/gridBulkEdit.js)
// listens while a fill or paste runs and shows one summary.
let reporter = null;

/** Set by `useGridBulkEdit` for the duration of a paste; `null` stops listening. */
export function setPasteRejectionReporter(callback) {
  reporter = callback;
}

/**
 * Reports a rejected value and returns `undefined` (the grid then leaves the
 * cell alone). `reason` is a short phrase that follows the column's name, e.g.
 * "can't be 0"; it is counted, so it must not contain the rejected text itself.
 */
export function rejectPastedValue(colDef, reason) {
  reporter?.(colDef?.headerName ?? colDef?.field ?? "Value", reason);
  return undefined;
}
