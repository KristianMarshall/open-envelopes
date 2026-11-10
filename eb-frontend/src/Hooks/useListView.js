import { useMediaQuery, useTheme } from "@mui/material";

/**
 * Grids switch to MUI X's list view (one card per row, edited in a dialog)
 * below this Material UI breakpoint: `down("sm")` is under 600px, the Galaxy
 * Z Fold's cover screen and other phones. The one place to change it.
 */
export const LIST_VIEW_BREAKPOINT = "sm";

/** Height of a card row (before the density factor), in px */
const LIST_VIEW_ROW_HEIGHT = 68;

/**
 * Whether a grid should show its list view, and the props that turn it on.
 *
 * Spread `gridProps` on the grid: it is `{}` on wider screens, so the grid is
 * exactly what it was (a prop set to `undefined` would override the grid's
 * default). `listViewColumn` must be a stable object, so define it outside the
 * component (see `transactionListViewColumn`).
 *
 * @param {object} listViewColumn - `{ field, renderCell }` of the card
 * @param {object} [extraProps] - More props for list view only, e.g. `onRowClick`
 * @returns {{ isListView: boolean, gridProps: object }}
 */
export default function useListView(listViewColumn, extraProps) {
  const theme = useTheme();
  const isListView = useMediaQuery(
    theme.breakpoints.down(LIST_VIEW_BREAKPOINT),
  );
  const gridProps = isListView
    ? {
        listView: true,
        listViewColumn,
        rowHeight: LIST_VIEW_ROW_HEIGHT,
        ...extraProps,
      }
    : {};
  return { isListView, gridProps };
}
