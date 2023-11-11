import { Add } from "@mui/icons-material";
import { Button } from "@mui/material";
import Box from "@mui/material/Box";
import {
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
import { calcTableWidth, currencyFormatter } from "../../utils/common";
import { useRef } from "react";
import StripedDataGrid from "../../Components/Common/StripedDataGrid";

export async function loader() {
  const [transactions, accounts, categories, vendors] = await Promise.all([
    fetchWrapper("transaction"),
    fetchWrapper("account"),
    fetchWrapper("category"),
    fetchWrapper("vendor"),
  ]);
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
              newRow: true,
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

async function saveTransactionRow(updatedRow) {
  if (updatedRow.newRow) {
    delete updatedRow.newRow;
    const response = await fetchWrapper("POST", "transaction", updatedRow);
    console.log(response);
  } else {
    const response = await fetchWrapper("PATCH", "transaction", updatedRow);
    console.log(response);
  }
  return updatedRow;
}

export default function Transactions() {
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
      valueOptions: vendors
        .map((v) => ({
          value: v.vendorID,
          label: v.vendorName,
        }))
        .concat({ value: 0, label: "None" }),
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
    <Box
      sx={{
        height: "85vh",
        maxWidth: calcTableWidth(columns),
      }}
    >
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
          processRowUpdate={(updatedRow, originalRow) =>
            saveTransactionRow(updatedRow)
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
