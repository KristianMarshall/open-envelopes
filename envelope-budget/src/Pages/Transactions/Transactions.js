import { Delete, FileCopy, Security } from "@mui/icons-material";
import { Button } from "@mui/material";
import Box from "@mui/material/Box";
import {
  DataGrid,
  GridToolbar,
  GridActionsCellItem,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

export async function loader() {
  const transactions = await fetchWrapper("transactions");
  return { transactions };
}

export default function Transactions() {
  const apiRef = useGridApiRef();
  const { transactions } = useLoaderData();

  const newColumns = [
    {
      field: "Date",
      headerName: "Date",
      type: "date",
      width: 150,
      editable: true,
      valueGetter: (params) => {
        if (!params.value) return params.value;
        return new Date(params.value);
      },
    },
    {
      field: "Amount",
      headerName: "Amount",
      type: "number",
      width: 100,
      editable: true,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return currencyFormatter.format(params.value);
      },
    },
    {
      field: "Category",
      headerName: "Category",
      width: 150,
      editable: true,
    },
    {
      field: "Account",
      headerName: "Account",
      width: 100,
      editable: true,
    },
    {
      field: "Vendor",
      headerName: "Vendor",
      width: 150,
      editable: true,
    },
    {
      field: "Memo",
      headerName: "Memo",
      width: 200,
      editable: true,
    },
  ];

  return (
    <Box sx={{ height: "80vh", maxWidth: "90vw" }}>
      {transactions[0] && (
        <DataGrid
          apiRef={apiRef}
          getRowId={(row) => row.transactionID}
          rows={transactions[0]}
          columns={newColumns}
          pageSizeOptions={[5]}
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
        />
      )}
      <Button
        onClick={() => {
          let newRow = { id: Math.random(), firstName: "test" };
          apiRef.current.updateRows([newRow]);
        }}
      >
        add row
      </Button>
    </Box>
  );
}
