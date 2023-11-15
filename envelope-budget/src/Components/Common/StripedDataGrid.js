import { Alert, Box, Snackbar, alpha, styled } from "@mui/material";
import { DataGrid, gridClasses } from "@mui/x-data-grid";
import { currencyFormatter } from "../../utils/common";
import { useState } from "react";

const ODD_OPACITY = 0.2;

const StripedDataGridTheme = styled(DataGrid)(({ theme }) => ({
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
    backgroundColor: theme.palette.success.dark,
  },
  "& .header": {
    fontWeight: theme.typography.fontWeightBold,
    fontSize: theme.typography.htmlFontSize,

    backgroundColor: theme.palette.grey[900] + " !important",
  },
}));

export const dataGridCurrency = (params) => {
  const value = currencyFormatter.format(params.value);
  return params.value === undefined ? params.value : value;
};

export const calcTableWidth = (columns) => {
  return columns.reduce((sum, column) => column.width + sum + 1, 0) + "px";
};

const StripedDataGrid = ({ ...props }) => {
  const [snackbar, setSnackbar] = useState(null);

  return (
    <Box
      sx={{
        height: "calc(100dvh - 100px)",
        maxWidth: calcTableWidth(props.columns),
      }}
    >
      <StripedDataGridTheme
        {...props}
        onProcessRowUpdateError={(params) =>
          setSnackbar({ children: params.message, severity: "error" })
        }
        getRowClassName={(params) => {
          let classes = [];
          classes.push(
            params.indexRelativeToCurrentPage % 2 === 0 ? "even" : "odd"
          );
          if (params.row.header) classes.push("header");
          if (params.row.newRow === false) classes.push("newRow");
          return classes.join(" ");
        }}
      />
      {!!snackbar && (
        <Snackbar
          open
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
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
