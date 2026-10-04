import { useContext, useEffect } from "react";
import { StateContext } from "../Context";
import { removeFunctionFromArray } from "../utils/common";

export default function useSSEvents(tableApiRef, eventName, entityIdField) {
  const stateContext = useContext(StateContext);

  const updateTableFromEvent = (event) => {
    if (event.table !== eventName) return;

    let rowData = event.data;
    if (entityIdField) {
      const existingRow = tableApiRef.current
        .getAllRowIds()
        .map((id) => tableApiRef.current.getRow(id))
        .find(
          (row) =>
            row?.gridRowID !== undefined &&
            row[entityIdField] === event.data[entityIdField],
        );
      if (existingRow)
        rowData = { ...rowData, gridRowID: existingRow.gridRowID };
    }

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
