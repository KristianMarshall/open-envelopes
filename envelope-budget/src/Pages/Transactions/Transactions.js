import { Delete, FileCopy, Security } from "@mui/icons-material";
import { Button, alpha, styled } from "@mui/material";
import Box from "@mui/material/Box";
import {
  DataGrid,
  GridToolbar,
  GridActionsCellItem,
  gridClasses,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import { currencyFormatter } from "../../utils/common";

export async function loader() {
  const transactions = await fetchWrapper("transaction");
  const accounts = await fetchWrapper("account");
  const categories = await fetchWrapper("category");
  return { transactions, accounts, categories };
}

const ODD_OPACITY = 0.2;

const StripedDataGrid = styled(DataGrid)(({ theme }) => ({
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
    "&.MuiDataGrid-row--editing": {
      backgroundColor: alpha(
        theme.palette.primary.main,
        ODD_OPACITY + theme.palette.action.selectedOpacity
      ),
      "&:hover, &.Mui-hovered": {
        backgroundColor: alpha(
          theme.palette.primary.main,
          ODD_OPACITY +
            theme.palette.action.selectedOpacity +
            theme.palette.action.hoverOpacity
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
}));

export default function Transactions() {
  const apiRef = useGridApiRef();
  const { transactions, accounts, categories } = useLoaderData();

  const columns = [
    {
      field: "transactionDate",
      headerName: "Date",
      type: "date",
      width: 110,
      editable: true,
      valueGetter: (params) => {
        if (!params.value) return params.value;
        return new Date(params.value);
      },
    },
    {
      field: "transactionAmt",
      headerName: "Amount",
      type: "number",
      width: 150,
      editable: true,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return currencyFormatter.format(params.value);
      },
      cellClassName: (params) => {
        if (params.value == null || params.value === 0) {
          return "";
        }
        return params.value < 0 ? "negative" : "positive";
      },
    },
    {
      field: "categoryID",
      headerName: "Category",
      type: "singleSelect",
      valueOptions: categories.map((c) => ({
        value: c.categoryID,
        label: c.categoryName,
      })),
      width: 180,
      editable: true,
    },
    {
      field: "accountID",
      headerName: "Account",
      type: "singleSelect",
      valueOptions: accounts.map((a) => ({
        value: a.accountID,
        label: a.accountName,
      })),
      width: 150,
      editable: true,
    },
    {
      field: "vendorID",
      headerName: "Vendor",
      width: 150,
      editable: true,
    },
    {
      field: "transactionMemo",
      headerName: "Memo",
      width: 200,
      editable: true,
    },
  ];

  return (
    <Box sx={{ height: "80vh", maxWidth: "90vw" }}>
      {transactions && (
        <StripedDataGrid
          apiRef={apiRef}
          getRowId={(row) => row.transactionID}
          rows={transactions}
          columns={columns}
          //pageSizeOptions={[5]}
          slots={{ toolbar: GridToolbar }}
          slotProps={{
            toolbar: {
              showQuickFilter: true,
            },
          }}
          autoPageSize
          density="compact"
          editMode="row"
          //checkboxSelection
          disableRowSelectionOnClick
          getRowClassName={(params) =>
            params.indexRelativeToCurrentPage % 2 === 0 ? "even" : "odd"
          }
        />
      )}
      <Button
        onClick={() => {
          let newRow = {
            transactionID:
              transactions[transactions.length - 1].transactionID + 1,
            transactionPending: 1,
          };
          apiRef.current.updateRows([newRow]);
        }}
      >
        add row
      </Button>
    </Box>
  );
}
