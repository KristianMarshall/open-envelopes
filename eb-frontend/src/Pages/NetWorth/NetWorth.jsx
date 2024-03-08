import { useLoaderData } from "react-router-dom";
import { Button } from "@mui/material";
import {
  GridActionsCellItem,
  GridToolbarContainer,
  useGridApiRef,
} from "@mui/x-data-grid";
import { Add, Delete } from "@mui/icons-material";
import { useRef } from "react";
import { DateTime } from "luxon";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { dateColumn, currencyColumn } from "../../Components/CustomColumns";

function TableToolbar({ addTransaction }) {
  return (
    <GridToolbarContainer sx={{ justifyContent: "flex-end", gap: 2 }}>
      <Button
        startIcon={<Add />}
        onClick={() => {
          addTransaction();
        }}
      >
        Add Transaction
      </Button>
    </GridToolbarContainer>
  );
}

export default function NetWorth() {
  const { netWorthTransactions = [], netWorthCategories = [] } =
    useLoaderData();
  const apiRef = useGridApiRef();
  const nextNetWorthTransactionID = useRef(0);

  function addTransaction() {
    let newRow = {
      netWorthID: nextNetWorthTransactionID.current--,
      netWorthAmt: "",
      netWorthCatID: "",
      netWorthDate: DateTime.now(),
      netWorthMemo: "",
      newRow: true,
    };
    apiRef.current.updateRows([newRow]);
    apiRef.current.startRowEditMode({
      id: newRow.netWorthID,
      fieldToFocus: "netWorthAmt",
    });
  }

  const columns = [
    {
      field: "netWorthDate",
      headerName: "Date",
      ...dateColumn,
    },
    {
      field: "netWorthAmt",
      headerName: "Amount",
      ...currencyColumn,
    },
    {
      field: "netWorthCatID",
      headerName: "Net Worth Category",
      width: 150,
      editable: true,
      type: "singleSelect",
      getOptionValue: (value) => value?.netWorthCatID || "",
      getOptionLabel: (value) => value.netWorthCatName,
      valueOptions: netWorthCategories,
    },
    {
      field: "transactionMemo",
      headerName: "Memo",
      width: 180,
      editable: true,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (/* params */) => {
        return [
          <GridActionsCellItem
            icon={<Delete />}
            key="delete"
            label="Delete"
            onClick={() => {
              //deleteAccount(params.row);
            }}
          />,
        ];
      },
    },
  ];

  return (
    <StripedDataGrid
      apiRef={apiRef}
      rows={netWorthTransactions}
      columns={columns}
      getRowId={(row) => row.netWorthID}
      density="compact"
      editMode="row"
      autoPageSize
      disableRowSelectionOnClick
      slots={{ toolbar: TableToolbar }}
      slotProps={{ toolbar: { addTransaction } }}
      processRowUpdate={(updatedRow, originalRow) => {
        if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
          //return updateAccount(updatedRow);
        } else return originalRow;
      }}
    />
  );
}
