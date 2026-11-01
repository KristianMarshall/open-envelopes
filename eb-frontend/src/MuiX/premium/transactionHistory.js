// Undo and redo for the Transactions grid. Undoing or redoing a row edit or a
// delete also saves it through the API; rows that were never saved aren't
// recorded.
import { createRowEditHistoryHandler } from "@mui/x-data-grid-premium";

export function createTransactionHistoryHandlers(
  getApiRef,
  saveRow,
  restoreRow,
  deleteRow,
  onSaved,
) {
  let pendingDelete;
  const getRowEditHandler = () => createRowEditHistoryHandler(getApiRef());

  return {
    historyEventHandlers: {
      rowEditStop: {
        store: (...params) => {
          const rowEditHandler = getRowEditHandler();
          const historyData = rowEditHandler.store(...params);
          return historyData?.oldRow?.newRow || historyData?.newRow?.newRow
            ? null
            : historyData;
        },
        validate: (...params) => getRowEditHandler().validate(...params),
        undo: async (data) => {
          await saveRow({ ...data.oldRow, newRow: false });
          await getRowEditHandler().undo(data);
          onSaved();
        },
        redo: async (data) => {
          await saveRow({ ...data.newRow, newRow: false });
          await getRowEditHandler().redo(data);
          onSaved();
        },
      },
      rowsSet: {
        store: () => pendingDelete ?? null,
        validate: (data, operation) => {
          const rowPresent = Boolean(getApiRef().current.getRow(data.id));
          return operation === "undo" ? !rowPresent : rowPresent;
        },
        undo: async (data) => {
          if (!data.row.newRow) await restoreRow(data.row);
          getApiRef().current.updateRows([data.row]);
          await getApiRef().current.setRowIndex(data.id, data.index);
          onSaved();
        },
        redo: async (data) => {
          if (!data.row.newRow) await deleteRow(data.row.transactionID);
          getApiRef().current.updateRows([{ ...data.row, _action: "delete" }]);
          onSaved();
        },
      },
    },
    recordDelete: (row, updateRows) => {
      const apiRef = getApiRef();
      const id = row.gridRowID ?? row.transactionID;
      pendingDelete = {
        id,
        index: apiRef.current.getAllRowIds().indexOf(id),
        row: { ...row },
      };
      try {
        updateRows();
      } finally {
        pendingDelete = undefined;
      }
    },
  };
}
