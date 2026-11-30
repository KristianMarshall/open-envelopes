import { Box, alpha, styled } from "@mui/material";
import { DataGrid, gridClasses, useGridApiRef } from "#mui-x/dataGrid";
import { use, useState } from "react";
import { StateContext } from "../../Context";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import useSavedGridLayout from "../../SavedLayouts/useSavedGridLayout";

const ODD_OPACITY = 0.2;

//TODO: use lighten and darken from mui to fix the highlight colors
const StripedDataGridTheme = styled(DataGrid)(({ theme }) => ({
  "& .MuiDataGrid-actionsCell": {
    opacity: 0,
    transition: "opacity 0.25s",
  },
  [`& .${gridClasses.row}:hover, .${gridClasses.row}.Mui-hovered`]: {
    "& .MuiDataGrid-actionsCell": {
      opacity: 1,
      transition: "opacity 0.25s",
    },
  },
  // The edit cells hide their underline, which was where an invalid value
  // (e.g. a new transaction with no envelope, or an amount of 0) showed red.
  // Outline the cell instead; the grid won't save the row until it's fixed.
  [`& .${gridClasses["cell--editing"]}:has(.Mui-error)`]: {
    boxShadow: `inset 0 0 0 2px ${theme.palette.error.main}`,
  },
  // Premium's fill handle (cell selection) sits on the focused cell, which is
  // the cell being edited right after "add row"; there is nothing to fill yet
  [`& .${gridClasses["cell--editing"]}.${gridClasses["cell--withFillHandle"]}::after`]:
    { display: "none" },
  // MUI draws the last column's separator 5px past its edge; a classic
  // scrollbar's room hides it on the desktop, but on a phone's overlay
  // scrollbar it made the grid scroll a few pixels sideways inside itself.
  // MUI clips it the same way once a grid scrolls sideways.
  [`& .${gridClasses["columnHeader--last"]}`]: { overflow: "hidden" },
  "& .positive": { color: theme.palette.success.light },
  "& .negative": { color: theme.palette.error.light },
  [`& .${gridClasses.row}.even`]: {
    backgroundColor: alpha(theme.palette.primary.main, 0.1),
    "&:hover, &.Mui-hovered": {
      backgroundColor: alpha(theme.palette.primary.main, ODD_OPACITY),
      "@media (hover: none)": {
        backgroundColor: "transparent",
      },
    },
    "&.MuiDataGrid-row--editing .MuiDataGrid-cell": {
      backgroundColor: alpha(theme.palette.primary.main, ODD_OPACITY - 0.1),
      "&:hover, &.Mui-hovered": {
        backgroundColor: alpha(
          theme.palette.primary.main,
          ODD_OPACITY + theme.palette.action.hoverOpacity,
        ),
        // Reset on touch devices, it doesn't add specificity
        "@media (hover: none)": {
          backgroundColor: alpha(
            theme.palette.primary.main,
            ODD_OPACITY + theme.palette.action.selectedOpacity,
          ),
        },
      },
    },
  },
  [`& .${gridClasses.row}.odd`]: {
    "&.MuiDataGrid-row--editing .MuiDataGrid-cell": {
      backgroundColor: "inherit",
    },
  },
  [`& .${gridClasses.row}.newRow`]: {
    backgroundColor: alpha(theme.palette.success.main, ODD_OPACITY),
  },
  [`& .${gridClasses.row}.pending`]: {
    backgroundColor: alpha(theme.palette.warning.main, ODD_OPACITY),
  },
  [`& .${gridClasses.row}.header`]: {
    fontWeight: theme.typography.fontWeightBold,
    fontSize: theme.typography.htmlFontSize,

    backgroundColor:
      theme.palette.grey[theme.palette.mode === "dark" ? 900 : 100],
  },
}));

const CHECKBOX_COLUMN_WIDTH = 50;

// The browser's scrollbar width, measured once: about 15px with classic
// scrollbars (Windows), 0 with overlay ones (phones, macOS)
let scrollbarWidth;
const getScrollbarWidth = () => {
  if (scrollbarWidth === undefined) {
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;top:-9999px;width:100px;height:100px;overflow:scroll";
    document.body.append(probe);
    scrollbarWidth = probe.offsetWidth - probe.clientWidth;
    probe.remove();
  }
  return scrollbarWidth;
};

// `resizedWidths` are the columns resized since the grid mounted (`columns`
// already has the saved ones). The cap leaves room for a vertical scrollbar,
// or rows that scroll would push the last column out and scroll sideways
// (an empty strip of that width when they don't)
const calcTableWidth = (
  columns,
  resizedWidths,
  visibilityModel,
  checkboxSelection,
) => {
  const visibleColumns = columns.filter(
    (column) => visibilityModel?.[column.field] !== false,
  );
  // A flex column stretches to fill the grid, so it counts at its maxWidth,
  // and without one there is no total width to cap the table at (a resized
  // one has a width of its own)
  const widthOf = (column) =>
    resizedWidths[column.field] ?? (column.flex ? column.maxWidth : column.width);
  if (visibleColumns.some((column) => column.flex && widthOf(column) === undefined))
    return undefined;
  return (
    visibleColumns.reduce(
      (sum, column) => widthOf(column) + sum + 2,
      // The selection checkbox column is added by the grid, not in `columns`
      (checkboxSelection ? CHECKBOX_COLUMN_WIDTH + 2 : 0) + getScrollbarWidth(),
    ) + "px"
  );
};

// `height` (optional) replaces the box's height, for a page that puts
// something above the grid (the Transactions chart). `layoutId` (an entry of
// SavedLayouts/registry.js) makes the table remember its columns on this device.
// `width` (optional) gives the table a width of its own, for tables that line
// up across pages (Settings: settingsTableWidth.js), which a narrower page
// shrinks; without it the table is as wide as its columns
const StripedDataGrid = ({ height, layoutId, width, ...props }) => {
  const isSmall = usePageMediaQuery("down", "sm");
  const { setSnackbar, density } = use(StateContext);

  const ownApiRef = useGridApiRef();
  const apiRef = props.apiRef ?? ownApiRef;
  const { columns, initialState, widths } = useSavedGridLayout(
    layoutId,
    apiRef,
    props.columns,
    props.initialState,
  );
  const [visibilityModel, setVisibilityModel] = useState(
    initialState?.columns?.columnVisibilityModel,
  );
  const tableWidth = calcTableWidth(
    columns,
    widths,
    visibilityModel,
    props.checkboxSelection,
  );

  return (
    <Box
      sx={{
        // A grid with autoPageSize fills the window's height; one with
        // autoHeight is as tall as its rows, and a fixed height would let it
        // spill out of this box, so the page got a second scrollbar
        // (the window less the top bar and MainLayout's padding above and
        // below the page), unless the page gives its own
        height: props.autoHeight
          ? undefined
          : // less what a page puts above its grid: --page-header, which
            // Settings sets for its section title (Layout/SettingsLayout.jsx)
            (height ?? "calc(100dvh - 104px - var(--page-header, 0px))"),
        // A list of cards has no columns to size it by: it takes the width
        // (and, beside other content, a line of its own)
        ...(props.listView
          ? { width: "100%" }
          : width
            ? { width, maxWidth: "100%" }
            : { maxWidth: tableWidth, minWidth: !isSmall && "30rem" }),
      }}
    >
      <StripedDataGridTheme
        // Pro and Premium grids only paginate with it
        pagination
        // Every column stays rendered while a grid narrower than its columns
        // scrolls sideways (beside the docked Accounts panel): with about ten
        // columns, leaving some out saves nothing, and it moved a row's cells
        // (the tests find them by position). Rows are still virtualized.
        disableColumnVirtualization
        {...props}
        apiRef={apiRef}
        columns={columns}
        initialState={initialState}
        // One setting (Settings > Display) for every table, so a page can't
        // choose its own
        density={density}
        // The app's own history (Undo/) replaces MUI's, which would also
        // handle Ctrl+Z and show undo buttons on the default toolbar
        historyStackSize={0}
        onProcessRowUpdateError={(params) => {
          // A page that handles them itself (useGridBulkEdit) says so
          if (props.onProcessRowUpdateError) {
            props.onProcessRowUpdateError(params);
            return;
          }
          if (params.message !== "new row")
            setSnackbar({ children: params.message, severity: "error" });
        }}
        // Escape on a row added in the grid and never saved (`newRow: true`)
        // removes it, instead of leaving an empty row until the page reloads
        onRowEditStop={(params, event, details) => {
          props.onRowEditStop?.(params, event, details);
          if (params.reason !== "escapeKeyDown" || params.row.newRow !== true)
            return;
          event.defaultMuiPrevented = true;
          details.api.stopRowEditMode({
            id: params.id,
            ignoreModifications: true,
          });
          details.api.updateRows([{ ...params.row, _action: "delete" }]);
        }}
        onColumnVisibilityModelChange={(newModel, details) => {
          setVisibilityModel(newModel);
          props.onColumnVisibilityModelChange?.(newModel, details);
        }}
        getRowClassName={(params) => {
          let classes = [];
          classes.push(
            params.indexRelativeToCurrentPage % 2 === 0 ? "even" : "odd",
          );
          //TODO: move these into their actual files. maybe as that might break the ordering
          if (params.row.header) classes.push("header");
          if (params.row.newRow !== undefined) classes.push("newRow");
          if (params.row.transactionPending === 1) classes.push("pending");
          return classes.join(" ");
        }}
      />
    </Box>
  );
};

export default StripedDataGrid;
