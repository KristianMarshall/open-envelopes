import { use, useEffect, useRef } from "react";
import { StateContext } from "../Context";
import { removeFunctionFromArray } from "../utils/common";

/**
 * Keeps a grid that holds its own rows in step with other sessions' changes.
 * Events of `eventName`'s table are applied to the grid behind `tableApiRef`:
 * - insert and update: the row is added or merged
 * - delete: the row (matched by `entityIdField`) is removed
 *
 * `entityIdField` is the row's ID column (e.g. "transactionID"). It matches
 * incoming rows to existing ones, and keeps an existing row's `gridRowID`.
 *
 * `options` (optional) cover rows that are hidden rather than deleted:
 * - `isRemoved(data)`: true when an event's data marks the row as gone (a
 *   soft delete, e.g. `endTransactionID` set), so the row is removed
 * - `fetchRow(id)`: resolves the full row for an update event about a row the
 *   grid doesn't hold (a soft-deleted row coming back, which arrives as a
 *   partial row); resolve to nothing to leave the grid as it is
 * - `toRow(data)`: turns an event's data into the grid's row shape (a grid
 *   whose row IDs or field names differ from the table's); it must cope with
 *   a partial row
 */
export default function useSSEvents(
  tableApiRef,
  eventName,
  entityIdField,
  options = {},
) {
  const stateContext = use(StateContext);
  // Read when an event arrives, so the options may be an inline object
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const findRow = (event) =>
    tableApiRef.current
      .getAllRowIds()
      .map((id) => tableApiRef.current.getRow(id))
      .find((row) => row && row[entityIdField] === event.data[entityIdField]);

  const removeRow = (row) => {
    const apiRef = tableApiRef.current;
    const id = apiRef.getRowId(row);
    // Nothing to save any more for a row that is being edited
    if (apiRef.getRowMode(id) === "edit")
      apiRef.stopRowEditMode({ id, ignoreModifications: true });
    apiRef.updateRows([{ ...row, _action: "delete" }]);
  };

  const updateTableFromEvent = (event) => {
    if (event.table !== eventName) return;
    const { isRemoved, fetchRow, toRow } = optionsRef.current;
    const existingRow = entityIdField ? findRow(event) : undefined;

    if (event.type === "delete" || isRemoved?.(event.data)) {
      if (existingRow) removeRow(existingRow);
      return;
    }

    if (!existingRow && fetchRow && event.type === "update") {
      fetchRow(event.data[entityIdField]).then((row) => {
        if (row && !findRow({ data: row })) tableApiRef.current.updateRows([row]);
      });
      return;
    }

    let rowData = toRow ? toRow(event.data) : event.data;
    if (existingRow?.gridRowID !== undefined)
      rowData = { ...rowData, gridRowID: existingRow.gridRowID };

    tableApiRef.current.updateRows([rowData]);
  };

  //Add event listener to update table when new event is received
  useEffect(() => {
    stateContext.eventCallbacks.current.push(updateTableFromEvent);
    return () => {
      stateContext.eventCallbacks.current = removeFunctionFromArray(
        stateContext.eventCallbacks.current,
        updateTableFromEvent
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
