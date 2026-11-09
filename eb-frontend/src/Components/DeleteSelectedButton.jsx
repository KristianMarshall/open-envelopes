import { useEffect, useState } from "react";
import { Delete } from "@mui/icons-material";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import {
  gridClasses,
  gridRowSelectionCountSelector,
  gridRowSelectionIdsSelector,
  useGridApiContext,
  useGridSelector,
} from "#mui-x/dataGrid";
import ToolbarActionButton from "./ToolbarActionButton";

/**
 * "Delete selected (n)" toolbar button for a grid with `checkboxSelection`,
 * with a confirm dialog. Put it in the grid's custom toolbar; it reads the
 * selection from the grid context. It renders nothing while no row is
 * selected, so the toolbar doesn't jump around or offer a dead button.
 *
 * - `onDelete(rows)`: async; deletes the selected rows (the grid's current row
 *   objects) and removes them from the grid. If it throws, nothing is assumed
 *   to be deleted: the selection stays and `onError(error)` runs.
 * - `onError(error)`: shows the failure (e.g. a snackbar).
 * - `itemName` / `itemNamePlural`: what the rows are, for the dialog ("1
 *   transaction", "3 transactions"). The plural defaults to `itemName` + "s".
 * - `undoable`: the dialog tells the user the delete can be undone (default
 *   true; pass false for a grid without history).
 *
 * Delete or Backspace on a focused cell also opens the dialog while rows are
 * selected, except in a row being edited (the key is the field's then). With
 * nothing selected the keys keep the grid's own meaning (clear the cell and
 * start editing).
 *
 * The button is disabled and the dialog can't be closed while a delete runs.
 * After a successful delete the selection is cleared.
 */
export default function DeleteSelectedButton({
  onDelete,
  onError,
  itemName = "row",
  itemNamePlural = `${itemName}s`,
  undoable = true,
}) {
  const apiRef = useGridApiContext();
  const count = useGridSelector(apiRef, gridRowSelectionCountSelector);
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);

  // A capture listener, so it runs before the grid's own Delete handling
  useEffect(() => {
    const gridElement = apiRef.current.rootElementRef.current;
    if (!gridElement) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
        return;
      const cell = event.target.closest?.(`.${gridClasses.cell}`);
      if (!cell || cell.closest(`.${gridClasses["row--editing"]}`)) return;
      if (gridRowSelectionCountSelector(apiRef) === 0) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(true);
    };
    gridElement.addEventListener("keydown", handleKeyDown, true);
    return () => gridElement.removeEventListener("keydown", handleKeyDown, true);
  }, [apiRef]);

  if (count === 0 && !running) return null;

  const noun = count === 1 ? itemName : itemNamePlural;

  const confirm = async () => {
    setRunning(true);
    try {
      const selected = gridRowSelectionIdsSelector(apiRef);
      const rows = [...selected].map(
        ([id, row]) => apiRef.current.getRow(id) ?? row,
      );
      await onDelete(rows);
      apiRef.current.setRowSelectionModel({ type: "include", ids: new Set() });
    } catch (error) {
      onError?.(error);
    } finally {
      setRunning(false);
      setOpen(false);
    }
  };

  return (
    <>
      <ToolbarActionButton
        label={`Delete selected (${count})`}
        Icon={Delete}
        size="small"
        disabled={running}
        onClick={() => setOpen(true)}
      />
      <Dialog
        open={open}
        onClose={() => !running && setOpen(false)}
        // The dialog is rendered inside the grid's React tree: keep its key
        // presses from reaching the grid's own keyboard handling
        onKeyDown={(event) => event.stopPropagation()}
        aria-labelledby="delete-selected-title"
      >
        <DialogTitle id="delete-selected-title">
          Delete {count} {noun}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {undoable
              ? "You can bring them back with Undo."
              : "This can't be undone."}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button autoFocus disabled={running} onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button color="error" disabled={running} onClick={confirm}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
