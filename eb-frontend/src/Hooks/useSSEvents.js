import { useContext, useEffect } from "react";
import { StateContext } from "../Context";
import { removeFunctionFromArray } from "../utils/common";

export default function useSSEvents(tableApiRef, eventName) {
  const stateContext = useContext(StateContext);

  const updateTableFromEvent = (event) => {
    if (event.table === eventName) tableApiRef.current.updateRows([event.data]);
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
