// Connects an editable grid to the app's undo history (`undoStack.js`).
//
//   const history = useUndoGrid("transaction", apiRef, { getRowId, isNewRow });
//
// While the grid is mounted it is where the resource's undone and redone rows
// are shown. The page then tells the history what the user did, once it was
// saved (`getRowId(row)` is the grid's row ID, `isNewRow(row)` whether the row
// was never saved; the resource is in `resources/`):
//   - history.recordSave(savedRow, originalRow) from `processRowUpdate` (an
//     edit, or the first save of a new row)
//   - history.recordSaveMany(pairs) after a fill or paste: `[[savedRow,
//     originalRow], ...]`, one step
//   - history.recordDelete(row) just before a saved row is removed
//   - history.recordDeleteMany(rows) just before several are removed: one step
//   - history.recordAdd(rows) after several saved rows were added at once
//     ("Got Paid"): one step
// (`StripedDataGrid` turns MUI's own history off with `historyStackSize={0}`.)
import { useEffect, useRef, useState } from "react";
import { AT_END, changesOf, registerUndoView } from "./undoResources";
import { push } from "./undoStack";

export default function useUndoGrid(resource, apiRef, { getRowId, isNewRow }) {
  const latestRef = useRef({ getRowId, isNewRow });
  useEffect(() => {
    latestRef.current = { getRowId, isNewRow };
  });

  // Show undone and redone rows in the grid
  useEffect(() => {
    const api = () => apiRef.current;
    return registerUndoView(resource, {
      getRow: (id) => api().getRow(id),
      update: (row) => api().updateRows([{ _action: "replace", row }]),
      insert: async (row, index) => {
        const id = latestRef.current.getRowId(row);
        api().updateRows([row]);
        // New rows are appended already
        if (index !== AT_END) await api().setRowIndex(id, index);
      },
      remove: (row) => api().updateRows([{ ...row, _action: "delete" }]),
      focus: (id, field) =>
        requestAnimationFrame(() => {
          const rowIndex = api().getRowIndexRelativeToVisibleRows(id);
          if (!(rowIndex >= 0)) return;
          api().setCellFocus(id, field);
          api().scrollToIndexes({ rowIndex, colIndex: 0 });
        }),
    });
  }, [resource, apiRef]);

  // Recorders: built once, they read the latest options when called
  const [history] = useState(() => {
    const entryOf = (row) => {
      const id = latestRef.current.getRowId(row);
      const index = apiRef.current.getAllRowIds().indexOf(id);
      return { id, index, row: { ...row } };
    };
    const editOf = (savedRow, originalRow) => ({
      id: latestRef.current.getRowId(savedRow),
      row: { ...savedRow },
      changes: changesOf(resource, savedRow, originalRow),
    });
    const record = (kind, entries) => {
      if (entries.length > 0) push({ resource, kind, data: { entries } });
    };
    const recordEdits = (edits) =>
      record(
        "edit",
        edits.filter((edit) => Object.keys(edit.changes).length > 0),
      );
    const recordDeleteMany = (rows) =>
      record(
        "delete",
        rows
          .filter((row) => !latestRef.current.isNewRow?.(row))
          .map(entryOf)
          .sort((a, b) => a.index - b.index),
      );
    return {
      recordSave: (savedRow, originalRow) => {
        if (latestRef.current.isNewRow?.(originalRow)) record("create", [entryOf(savedRow)]);
        else recordEdits([editOf(savedRow, originalRow)]);
      },
      recordSaveMany: (pairs) =>
        recordEdits(pairs.map(([savedRow, originalRow]) => editOf(savedRow, originalRow))),
      recordAdd: (rows) => record("create", rows.map(entryOf)),
      recordDelete: (row) => recordDeleteMany([row]),
      recordDeleteMany,
    };
  });
  return history;
}
