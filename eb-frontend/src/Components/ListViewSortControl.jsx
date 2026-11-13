import { useState } from "react";
import { Menu, MenuItem, Tooltip } from "@mui/material";
import { SwapVert } from "@mui/icons-material";
import {
  ToolbarButton,
  gridSortModelSelector,
  useGridApiContext,
  useGridSelector,
} from "#mui-x/dataGrid";

/**
 * A toolbar sort menu for a grid in list view, which has no column headers to
 * click. `options` are `{ label, field, sort }` ("asc" or "desc"); the one
 * matching the grid's sort model is ticked.
 */
export default function ListViewSortControl({ options }) {
  const apiRef = useGridApiContext();
  const sortModel = useGridSelector(apiRef, gridSortModelSelector);
  const [anchor, setAnchor] = useState(null);

  const isCurrent = (option) =>
    sortModel.length === 1 &&
    sortModel[0].field === option.field &&
    sortModel[0].sort === option.sort;

  return (
    <>
      <Tooltip title="Sort">
        <ToolbarButton
          aria-label="Sort"
          aria-haspopup="menu"
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <SwapVert fontSize="small" />
        </ToolbarButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
      >
        {options.map((option) => (
          <MenuItem
            key={option.label}
            selected={isCurrent(option)}
            onClick={() => {
              apiRef.current.setSortModel([
                { field: option.field, sort: option.sort },
              ]);
              setAnchor(null);
            }}
          >
            {option.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
