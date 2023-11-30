import { Add, Delete } from "@mui/icons-material";
import { Button } from "@mui/material";
import {
  GridToolbarContainer,
  GridToolbarColumnsButton,
  GridToolbarFilterButton,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarQuickFilter,
  useGridApiContext,
  useGridApiRef,
  GridActionsCellItem,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import { useRef } from "react";
import StripedDataGrid, {
  DateEditCell,
} from "../../Components/Common/StripedDataGrid";
import { dataGridCurrency } from "../../utils/common";
import { DateTime } from "luxon";

//TODO: move to stripedDataGrid
function TableToolbar() {
  const apiRef = useGridApiContext();
  const nextTransactionID = useRef(0);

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
              transactionID: nextTransactionID.current--,
              transactionDate: new Date(),
              categoryID: "",
              accountID: "",
              vendorID: "",
              transactionPending: 0,
              newRow: true,
            };
            apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
            apiRef.current.updateRows([newRow]);
            apiRef.current.startRowEditMode({
              id: newRow.transactionID,
              fieldToFocus: "transactionAmt",
            });
          }}
        >
          add row
        </Button>
      </div>
      <GridToolbarQuickFilter />
    </GridToolbarContainer>
  );
}

async function saveTransactionRow(updatedRow, apiRef) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "transaction",
      body: {
        ...updatedRow,
        newRow: undefined,
        transactionID: undefined,
      },
    });

    //delete temp row
    apiRef.current.updateRows([{ ...updatedRow, _action: "delete" }]);

    updatedRow.newRow = false;
    updatedRow.transactionID = response.insertId;
    console.log(response);
  } else {
    const response = await fetchWrapper({
      method: "PATCH",
      url: "transaction",
      body: {
        ...updatedRow,
        newRow: undefined,
      },
    });
    console.log(response);
  }
  return updatedRow;
}

async function deleteTransactionRow(row, apiRef) {
  if (!row.newRow)
    await fetchWrapper({
      method: "DELETE",
      url: "transaction",
      body: { id: row.transactionID },
    });
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
}

export default function Transactions() {
  const apiRef = useGridApiRef();
  const { transactions, accounts, categories, vendors } = useLoaderData();

  const columns = [
    {
      field: "transactionDate",
      headerName: "Date",
      width: 135,
      editable: true,
      valueGetter: (params) => {
        if (!params.value) return params.value;
        return DateTime.fromISO(params.value);
      },
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return params.value.toLocaleString({
          weekday: "short",
          month: "short",
          day: "2-digit",
          year: "numeric",
        });
      },
      renderEditCell: (params) => <DateEditCell {...params} />,
    },
    {
      field: "transactionAmt",
      headerName: "Amount",
      type: "number",
      width: 110,
      editable: true,
      valueFormatter: dataGridCurrency,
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
      width: 180,
      editable: true,
    },
    {
      field: "transactionPending",
      headerName: "Pending",
      type: "boolean",
      width: 50,
      editable: true,
    },
    {
      field: "newRow",
      headerName: "New Row",
      width: 0,
      editable: false,
      hideable: false,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (params) => [
        <GridActionsCellItem
          icon={<Delete />}
          key="delete"
          label="Delete"
          onClick={() => {
            deleteTransactionRow(params.row, apiRef);
          }}
          showInMenu
        />,
      ],
    },
  ];

  return (
    <StripedDataGrid
      apiRef={apiRef}
      getRowId={(row) => row.transactionID}
      rows={transactions || []}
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
      processRowUpdate={(updatedRow, originalRow) => {
        if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow))
          return saveTransactionRow(updatedRow, apiRef);
        else return originalRow;
      }}
      initialState={{
        sorting: {
          sortModel: [{ field: "newRow", sort: "desc" }],
        },
        columns: {
          columnVisibilityModel: {
            newRow: false,
          },
        },
      }}
    />
  );
}
