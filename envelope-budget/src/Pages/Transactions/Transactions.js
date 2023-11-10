import { Add, Delete, FileCopy, Security } from "@mui/icons-material";
import { Button, alpha, styled } from "@mui/material";
import Box from "@mui/material/Box";
import {
  DataGrid,
  GridToolbar,
  GridActionsCellItem,
  gridClasses,
  useGridApiRef,
  GridToolbarContainer,
  GridToolbarColumnsButton,
  GridToolbarFilterButton,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarQuickFilter,
  useGridApiContext,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import { currencyFormatter } from "../../utils/common";
import { useRef } from "react";

export async function loader() {
  const transactions = await fetchWrapper("transaction");
  const accounts = await fetchWrapper("account");
  const categories = await fetchWrapper("category");
  const vendors = await fetchWrapper("vendor");
  return { transactions, accounts, categories, vendors };
}

function TableToolbar() {
  const apiRef = useGridApiContext();
  const { transactions } = useLoaderData();
  const nextTransactionID = useRef(
    transactions.reduce((max, t) => Math.max(max, t.transactionID), 0) + 1
  );

  return (
    <GridToolbarContainer sx={{ justifyContent: "space-between" }}>
      <div>
        <GridToolbarColumnsButton />
        <GridToolbarFilterButton />
        <GridToolbarDensitySelector />
        <GridToolbarExport />
        <Button
          startIcon={<Add />}
          size="small"
          onClick={() => {
            let newRow = {
              transactionID: nextTransactionID.current++,
              transactionDate: new Date(),
              transactionPending: 1,
            };
            apiRef.current.updateRows([newRow]);
            apiRef.current.startRowEditMode({ id: newRow.transactionID });
          }}
        >
          add row
        </Button>
      </div>
      <GridToolbarQuickFilter />
    </GridToolbarContainer>
  );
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
  const { transactions, accounts, categories, vendors } = useLoaderData();

  const columns = [
    {
      field: "transactionDate",
      headerName: "Date",
      type: "date",
      width: 135,
      editable: true,
      valueGetter: (params) => {
        if (!params.value) return params.value;
        return new Date(params.value);
      },
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return params.value.toDateString();
      },
    },
    {
      field: "transactionAmt",
      headerName: "Amount",
      type: "number",
      width: 120,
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
      type: "singleSelect",
      valueOptions: vendors.map((v) => ({
        value: v.vendorID,
        label: v.vendorName,
      })),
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
    <Box sx={{ height: "85vh", maxWidth: "90vw" }}>
      {transactions && (
        <StripedDataGrid
          //apiRef={apiRef}
          getRowId={(row) => row.transactionID}
          rows={transactions}
          columns={columns}
          //pageSizeOptions={[5]}
          slots={{ toolbar: TableToolbar }}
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
          initialState={{
            sorting: {
              sortModel: [{ field: "transactionDate", sort: "desc" }],
            },
          }}
        />
      )}
    </Box>
  );
}
