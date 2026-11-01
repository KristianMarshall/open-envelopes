// The Community grid has no undo/redo history, so deletes aren't recorded.
export function createTransactionHistoryHandlers() {
  return {
    historyEventHandlers: undefined,
    recordDelete: (_row, updateRows) => updateRows(),
  };
}
