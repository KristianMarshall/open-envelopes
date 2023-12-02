import {
  Alert,
  Box,
  Snackbar,
  alpha,
  styled,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { DataGrid, gridClasses } from "@mui/x-data-grid";
import { currencyFormatter } from "../../../utils/common";
import { useState } from "react";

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
          ODD_OPACITY + theme.palette.action.hoverOpacity
        ),
        // Reset on touch devices, it doesn't add specificity
        "@media (hover: none)": {
          backgroundColor: alpha(
            theme.palette.primary.main,
            ODD_OPACITY + theme.palette.action.selectedOpacity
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

export const dataGridCurrency = (params) => {
  const value = currencyFormatter.format(params.value);
  return params.value === undefined ? params.value : value;
};

export const calcTableWidth = (columns, visibilityModel) => {
  return (
    columns.reduce((sum, column) => {
      if (visibilityModel[column.field] === false) return sum;
      else return column.width + sum + 1;
    }, 0) + "px"
  );
};

const StripedDataGrid = ({ ...props }) => {
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));

  const [snackbar, setSnackbar] = useState(null);
  const [tableWidth, setTableWidth] = useState(
    calcTableWidth(
      props.columns,
      props?.initialState?.columns?.columnVisibilityModel
    )
  );

  return (
    <Box
      sx={{
        height: "calc(100dvh - 100px)",
        maxWidth: tableWidth,
        minWidth: !isSmall && "30rem",
      }}
    >
      <StripedDataGridTheme
        {...props}
        onProcessRowUpdateError={(params) =>
          setSnackbar({ children: params.message, severity: "error" })
        }
        onColumnVisibilityModelChange={(newModel) =>
          setTableWidth(calcTableWidth(props.columns, newModel))
        }
        getRowClassName={(params) => {
          let classes = [];
          classes.push(
            params.indexRelativeToCurrentPage % 2 === 0 ? "even" : "odd"
          );
          //TODO: move these into their actual files. maybe as that might break the ordering
          if (params.row.header) classes.push("header");
          if (params.row.newRow !== undefined) classes.push("newRow");
          if (params.row.transactionPending === 1) classes.push("pending");
          return classes.join(" ");
        }}
      />
      {!!snackbar && (
        <Snackbar
          open
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          onClose={() => setSnackbar(null)}
          autoHideDuration={6000}
        >
          <Alert {...snackbar} onClose={() => setSnackbar(null)} />
        </Snackbar>
      )}
    </Box>
  );
};

export default StripedDataGrid;
