import {
  Add,
  CallSplit,
  Delete,
  ViewColumn,
  FilterList,
  FileDownload,
  Undo,
  Redo,
} from "@mui/icons-material";
import { Box, Button, Tooltip } from "@mui/material";
import {
  useGridApiContext,
  useGridApiRef,
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  ColumnsPanelTrigger,
  FilterPanelTrigger,
  ExportCsv,
} from "#mui-x/dataGrid";
import { createTransactionHistoryHandlers } from "#mui-x/transactionHistory";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { equalRow } from "../../utils/common";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import {
  dateColumn,
  categoryColumn,
  currencyColumn,
} from "../../Components/CustomColumns";
import {
  AccountEditCell,
  VendorEditCell,
} from "../../Components/CustomEditCells";
import { DateTime } from "luxon";
import useSSEvents from "../../Hooks/useSSEvents";

const getTransactionGridRowId = (row) => row.gridRowID ?? row.transactionID;

async function saveTransactionRow(updatedRow) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "transaction",
      body: {
        ...updatedRow,
        transactionDate:
          updatedRow.transactionDate instanceof DateTime
            ? updatedRow.transactionDate.toISODate()
            : updatedRow.transactionDate,
        vendorID: updatedRow.vendorID || undefined,
        newRow: undefined,
        transactionID: undefined,
        gridRowID: undefined,
        id: undefined,
      },
    });

    updatedRow.newRow = false;
    updatedRow.transactionID = response.insertId;
  } else {
    await fetchWrapper({
      method: "PATCH",
      url: "transaction",
      body: {
        ...updatedRow,
        id: undefined,
        vendorID: updatedRow.vendorID || undefined,
        transactionDate:
          updatedRow.transactionDate instanceof DateTime
            ? updatedRow.transactionDate.toISODate()
            : updatedRow.transactionDate,
        newRow: undefined,
        gridRowID: undefined,
      },
    });
  }

  return updatedRow;
}

async function restoreDeletedTransaction(row) {
  await fetchWrapper({
    method: "POST",
    url: "transaction",
    body: {
      ...row,
      transactionDate:
        row.transactionDate instanceof DateTime
          ? row.transactionDate.toISODate()
          : row.transactionDate,
      vendorID: row.vendorID || undefined,
      newRow: undefined,
      gridRowID: undefined,
      id: undefined,
      skipRowEqualCheck: undefined,
    },
  });
}

async function deleteSavedTransaction(transactionID) {
  await fetchWrapper({
    method: "DELETE",
    url: "transaction",
    body: { id: transactionID },
  });
}

async function deleteTransactionRow(row, apiRef, revalidator, recordDelete) {
  if (!row.newRow) await deleteSavedTransaction(row.transactionID);
  recordDelete(row, () =>
    apiRef.current.updateRows([{ ...row, _action: "delete" }]),
  );
  //TODO this is very BAD and i don't know how to fix it nicely. it is here to update the account balance in the layout route
  revalidator.revalidate();
}

async function splitTransactionRow(row, apiRef, nextTransactionID) {
  const gridRowID = getTransactionGridRowId(row);
  const rowMode = apiRef.current.getRowMode(gridRowID);
  const currentRow =
    rowMode === "edit"
      ? apiRef.current.getRowWithUpdatedValues(gridRowID)
      : row;

  const transactionTotal = currentRow.transactionAmt;

  const newMemo = currentRow.transactionMemo?.includes("(split)")
    ? currentRow.transactionMemo
    : (currentRow.transactionMemo || "") + "(split)";

  if (rowMode === "edit")
    await apiRef.current.stopRowEditMode({
      id: getTransactionGridRowId(currentRow),
    });

  //Update original row with half the amount
  currentRow.transactionAmt = Number(
    (currentRow.transactionAmt / 2).toFixed(2),
  );
  currentRow.transactionMemo = newMemo;
  currentRow.newRow = false;
  //TODO: screen doesn't update after this
  await apiRef.current.updateRows([currentRow]);

  //Create new split row with half the amount
  let newRow = {
    transactionID: nextTransactionID,
    gridRowID: nextTransactionID,
    transactionDate: currentRow.transactionDate,
    transactionAmt: transactionTotal - currentRow.transactionAmt,
    categoryID: currentRow.categoryID,
    accountID: currentRow.accountID,
    vendorID: currentRow.vendorID,
    transactionPending: currentRow.transactionPending,
    transactionMemo: newMemo,
    newRow: true,
    skipRowEqualCheck: true,
  };
  apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
  apiRef.current.updateRows([newRow]);

  //Start editing the new row
  apiRef.current.startRowEditMode({
    id: newRow.transactionID,
    fieldToFocus: "categoryID",
  });

  saveTransactionRow(currentRow);
}

function TransactionsToolbar({ onAddRow }) {
  return (
    <Toolbar sx={{ gap: 1, px: 1 }}>
      <ToolbarButton
        render={(props) => (
          <Button
            {...props}
            startIcon={<Add />}
            size="small"
            onClick={(event) => {
              props.onClick?.(event);
              onAddRow();
            }}
          >
            add row
          </Button>
        )}
      />
      <ColumnsPanelTrigger
        render={(props) => (
          <ToolbarButton {...props} aria-label="Columns">
            <ViewColumn fontSize="small" />
          </ToolbarButton>
        )}
      />
      <FilterPanelTrigger
        render={(props) => (
          <ToolbarButton {...props} aria-label="Filters">
            <FilterList fontSize="small" />
          </ToolbarButton>
        )}
      />
      <ExportCsv
        render={(props) => (
          <ToolbarButton {...props} aria-label="Export CSV">
            <FileDownload fontSize="small" />
          </ToolbarButton>
        )}
      />
      <UndoRedoButtons />
      <DataGridQuickFilter
        label="Search transactions"
        clearLabel="Clear transaction search"
        sx={{ marginLeft: "auto" }}
      />
    </Toolbar>
  );
}

function UndoRedoButtons() {
  const apiRef = useGridApiContext();
  const [historyState, setHistoryState] = useState({
    enabled: false,
    canUndo: false,
    canRedo: false,
  });

  useEffect(() => {
    // stateChange fires for every grid update (scrolling included), so only
    // re-render when the history actually changes
    const updateHistoryState = () => {
      const history = apiRef.current.history;
      const next = {
        enabled: Boolean(history),
        canUndo: history?.canUndo() ?? false,
        canRedo: history?.canRedo() ?? false,
      };
      setHistoryState((current) =>
        current.enabled === next.enabled &&
        current.canUndo === next.canUndo &&
        current.canRedo === next.canRedo
          ? current
          : next,
      );
    };

    updateHistoryState();
    return apiRef.current.subscribeEvent("stateChange", updateHistoryState);
  }, [apiRef]);

  if (!historyState.enabled) return null;

  return (
    <>
      <Tooltip title="Undo">
        <span>
          <ToolbarButton
            aria-label="Undo"
            disabled={!historyState.canUndo}
            onClick={() => apiRef.current.history.undo()}
          >
            <Undo fontSize="small" />
          </ToolbarButton>
        </span>
      </Tooltip>
      <Tooltip title="Redo">
        <span>
          <ToolbarButton
            aria-label="Redo"
            disabled={!historyState.canRedo}
            onClick={() => apiRef.current.history.redo()}
          >
            <Redo fontSize="small" />
          </ToolbarButton>
        </span>
      </Tooltip>
    </>
  );
}

export default function Transactions() {
  const revalidator = useRevalidator();
  const apiRef = useGridApiRef();
  const transactionHistory = useMemo(
    () =>
      createTransactionHistoryHandlers(
        () => apiRef,
        saveTransactionRow,
        restoreDeletedTransaction,
        deleteSavedTransaction,
        () => revalidator.revalidate(),
      ),
    [apiRef, revalidator],
  );
  const nextTransactionIDRef = useRef(0);
  useSSEvents(apiRef, "transaction", "transactionID");
  const { transactions, accounts, categories, vendors } = useLoaderData();
  const [tableData] = useState(transactions || []);

  const handleAddRow = () => {
    const transactionID = nextTransactionIDRef.current--;
    const newRow = {
      transactionID,
      gridRowID: transactionID,
      transactionDate: DateTime.now(),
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
  };

  const columns = [
    {
      field: "transactionDate",
      headerName: "Date",
      ...dateColumn,
    },
    {
      field: "transactionAmt",
      headerName: "Amount",
      ...currencyColumn,
    },
    {
      field: "categoryID",
      headerName: "Envelope",
      ...categoryColumn(categories),
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "accountID",
      headerName: "Account",
      width: 150,
      editable: true,
      type: "singleSelect",
      getOptionValue: (value) => value?.accountID || "",
      getOptionLabel: (value) => value.accountName,
      valueOptions: accounts || [],
      renderEditCell: (params) => <AccountEditCell {...params} />,
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "vendorID",
      headerName: "Vendor",
      width: 150,
      editable: true,
      type: "singleSelect",
      getOptionValue: (value) => value?.vendorID || "",
      getOptionLabel: (value) => value.vendorName,
      valueOptions: vendors || [],
      renderEditCell: (params) => <VendorEditCell {...params} />,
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
      type: "boolean",
      width: 50,
      editable: false,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      renderCell: (params) => (
        <GridActionsCell {...params}>
          <GridActionsCellItem
            icon={<CallSplit />}
            label="Split"
            onClick={() => {
              splitTransactionRow(
                params.row,
                apiRef,
                nextTransactionIDRef.current--,
              );
            }}
            showInMenu
          />
          <GridActionsCellItem
            icon={<Delete />}
            label="Delete"
            onClick={() => {
              deleteTransactionRow(
                params.row,
                apiRef,
                revalidator,
                transactionHistory.recordDelete,
              );
            }}
            showInMenu
          />
        </GridActionsCell>
      ),
    },
  ];

  return (
    <Box>
      <StripedDataGrid
        apiRef={apiRef}
        getRowId={getTransactionGridRowId}
        rows={tableData}
        columns={columns}
        autoPageSize
        density="compact"
        editMode="row"
        disableRowSelectionOnClick
        sx={{
          '& .MuiDataGrid-cell[data-field="transactionMemo"].MuiDataGrid-cell--editing .MuiInputBase-input':
            {
              paddingLeft: "9px",
              paddingRight: "9px",
            },
        }}
        slots={{
          toolbar: TransactionsToolbar,
        }}
        slotProps={{
          toolbar: {
            onAddRow: handleAddRow,
          },
        }}
        showToolbar
        historyEventHandlers={transactionHistory.historyEventHandlers}
        processRowUpdate={async (updatedRow, originalRow) => {
          if (
            updatedRow.skipRowEqualCheck ||
            !equalRow(updatedRow, originalRow)
          ) {
            delete updatedRow.skipRowEqualCheck;
            const savedRow = await saveTransactionRow(updatedRow);
            //TODO this is very BAD and i don't know how to fix it nicely. it is here to update the account balance in the layout route
            revalidator.revalidate();
            return savedRow;
          } else return originalRow;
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
          density: "comfortable",
        }}
      />
    </Box>
  );
}
