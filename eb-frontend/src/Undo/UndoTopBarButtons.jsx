// The top bar's Undo and Redo buttons, the list of recent changes between them and the keyboard shortcuts (Ctrl+Z,
// Ctrl+Shift+Z, Ctrl+Y) for the app's one undo history (`undoStack.js`).
// Mounted once, in the top bar.
import { Redo, Undo } from "@mui/icons-material";
import { IconButton, Tooltip } from "@mui/material";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { getState, subscribe } from "./undoStack";
import RecentChanges from "./RecentChanges";
import usePerformUndo from "./usePerformUndo";

export default function UndoTopBarButtons() {
  const { canUndo, canRedo, undoLabel, redoLabel } = useSyncExternalStore(
    subscribe,
    getState,
  );
  const perform = usePerformUndo();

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
      <RecentChanges disabled={!canUndo} onUndo={(step) => perform("undo", step)} />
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
