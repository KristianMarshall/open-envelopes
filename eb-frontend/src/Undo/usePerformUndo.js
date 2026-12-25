// Undoes or redoes the latest step (`undoStack.js`): `perform("undo")`, or one
// chosen step: `perform("undo", step)`. After it the loaders are refreshed once and the snackbar says what happened; the page
// doesn't change. For the top bar's buttons and a message's own Undo.
import { use } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../Context";
import { redo, undo } from "./undoStack";

export default function usePerformUndo() {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);

  const perform = async (direction, step) => {
    const result = await (direction === "undo" ? undo(step) : redo(step));
    if (!result) return;
    if (result.ok) {
      revalidator.revalidate();
      setSnackbar({
        children: `${direction === "undo" ? "Undid" : "Redid"}: ${result.label}`,
        severity: "success",
      });
    } else {
      setSnackbar({
        children: `Couldn't ${direction} ${result.label}: ${result.message}${
          result.dropped ? " (removed from the history)" : ""
        }`,
        severity: "error",
      });
    }
  };

  return perform;
}
