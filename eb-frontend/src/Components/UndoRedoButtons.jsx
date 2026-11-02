import { Redo, Undo } from "@mui/icons-material";
import { Tooltip } from "@mui/material";
import { ToolbarButton, useGridApiContext } from "#mui-x/dataGrid";
import { useGridHistoryState } from "#mui-x/gridHistory";

/**
 * Undo and Redo toolbar buttons for a grid that has an undo history (see
 * `useGridRowHistory`). Renders nothing on the Community grid, which has none.
 * Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y in the grid are handled by the grid itself.
 */
export default function UndoRedoButtons() {
  const apiRef = useGridApiContext();
  const { enabled, canUndo, canRedo } = useGridHistoryState(apiRef);

  if (!enabled) return null;

  return (
    <>
      <Tooltip title="Undo">
        <span>
          <ToolbarButton
            aria-label="Undo"
            disabled={!canUndo}
            onClick={() => apiRef.current.history.undo()}
          >
            <Undo fontSize="small" />
          </ToolbarButton>
        </span>
      </Tooltip>
      <Tooltip title="Redo">
        <span>
          <ToolbarButton
            aria-label="Redo"
            disabled={!canRedo}
            onClick={() => apiRef.current.history.redo()}
          >
            <Redo fontSize="small" />
          </ToolbarButton>
        </span>
      </Tooltip>
    </>
  );
}
