import { useEffect } from "react";
import { removeFunctionFromArray } from "../utils/common";
import useProvidedState from "./useProvidedState";

export default function useSSEvents(tableApiRef, eventName) {
  const { eventCallbacks } = useProvidedState();

  const updateTableFromEvent = (event) => {
    if (event.table === eventName) tableApiRef.current.updateRows([event.data]);
  };

  //Add event listener to update table when new event is received
  useEffect(() => {
    eventCallbacks.current.push(updateTableFromEvent);
    return () => {
      eventCallbacks.current = removeFunctionFromArray(
        eventCallbacks.current,
        updateTableFromEvent
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
