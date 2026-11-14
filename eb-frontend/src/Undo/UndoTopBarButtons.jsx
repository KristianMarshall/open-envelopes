// The top bar's Undo and Redo buttons and the keyboard shortcuts (Ctrl+Z,
// Ctrl+Shift+Z, Ctrl+Y) for the app's one undo history (`undoStack.js`).
// Mounted once, in the top bar. After a step it refreshes the loaders once and
// says what happened in the snackbar; the page doesn't change.
import { Redo, Undo } from "@mui/icons-material";
import { IconButton, Tooltip } from "@mui/material";
import { use, useEffect, useRef, useSyncExternalStore } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../Context";
import { getState, redo, subscribe, undo } from "./undoStack";

export default function UndoTopBarButtons() {
  const { canUndo, canRedo, undoLabel, redoLabel } = useSyncExternalStore(
    subscribe,
    getState,
  );
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);

  const perform = async (direction) => {
    const result = await (direction === "undo" ? undo() : redo());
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

  // The listener is added once and calls the latest `perform`
  const performRef = useRef(perform);
  useEffect(() => {
    performRef.current = perform;
  });
  useEffect(() => {
    const onKeyDown = (event) => {
      // Fields keep the browser's text undo; a grid that handled the key
      // itself (its own history) has called preventDefault; a modal dialog
      // owns the keyboard
      if (event.defaultPrevented || event.altKey) return;
      if (event.target.closest?.("input, textarea, [contenteditable]")) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      let direction;
      if (key === "z") direction = event.shiftKey ? "redo" : "undo";
      else if (key === "y" && !event.shiftKey) direction = "redo";
      else return;
      event.preventDefault();
      performRef.current(direction);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <Tooltip title={undoLabel ? `Undo ${undoLabel}` : "Undo"} describeChild>
        <span>
          <IconButton
            color="inherit"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={() => perform("undo")}
          >
            <Undo />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title={redoLabel ? `Redo ${redoLabel}` : "Redo"} describeChild>
        <span>
          <IconButton
            color="inherit"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={() => perform("redo")}
          >
            <Redo />
          </IconButton>
        </span>
      </Tooltip>
    </>
  );
}
