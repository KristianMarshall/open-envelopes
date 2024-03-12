import { useLoaderData } from "react-router-dom";
import { Button } from "@mui/material";
import {
  GridActionsCellItem,
  GridToolbarContainer,
  useGridApiRef,
} from "@mui/x-data-grid";
import { Add, Delete, Settings } from "@mui/icons-material";
import { useRef } from "react";
import { DateTime } from "luxon";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { dateColumn, currencyColumn } from "../../Components/CustomColumns";
import { NetWorthEditCell } from "../../Components/CustomEditCells";
import { fetchWrapper } from "../../utils/api";

function TableToolbar({ addTransaction, openSettings }) {
  return (
    <GridToolbarContainer sx={{ justifyContent: "flex-end", gap: 2 }}>
      <Button
        startIcon={<Settings />}
        onClick={() => {
          openSettings();
        }}
      >
        Settings
      </Button>
      <Button
        startIcon={<Add />}
        onClick={() => {
          addTransaction();
        }}
      >
        Transaction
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

  async function updateTransaction(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "networth",
      body: {
        ...updatedRow,
        netWorthID: updatedRow.newRow ? undefined : updatedRow.netWorthID,
        newRow: undefined,
      },
    });

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      apiRef.current.updateRows([
        { netWorthID: updatedRow.netWorthID, _action: "delete" },
      ]);
      updatedRow.netWorthID = response.insertId;
    }

    return updatedRow;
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
      renderEditCell: (params) => <NetWorthEditCell {...params} />,
    },
    {
      field: "netWorthMemo",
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
          return updateTransaction(updatedRow);
        } else return originalRow;
      }}
    />
  );
}
