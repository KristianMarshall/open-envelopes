import {
  Add,
  CallSplit,
  Delete,
  ViewColumn,
  FilterList,
  FileDownload,
} from "@mui/icons-material";
import { Box } from "@mui/material";
import {
  useGridApiRef,
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  ColumnsPanelTrigger,
  FilterPanelTrigger,
  ExportCsv,
} from "#mui-x/dataGrid";
import { useGridRowHistory } from "#mui-x/gridHistory";
import { useGridBulkEdit } from "#mui-x/gridBulkEdit";
import { fetchWrapper } from "../../utils/api";
import {
  useLoaderData,
  useRevalidator,
  useRouteLoaderData,
} from "react-router";
import { routeIds } from "../../Routes/routes";
import { use, useRef, useState } from "react";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { equalRow } from "../../utils/common";
import UndoRedoButtons from "../../Components/UndoRedoButtons";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import DeleteSelectedButton from "../../Components/DeleteSelectedButton";
import deleteGridRows from "../../utils/deleteGridRows";
import {
  dateColumn,
  categoryColumn,
  currencyColumn,
  optionPastedValueParser,
  booleanPastedValueParser,
  textPastedValueParser,
} from "../../Components/CustomColumns";
import {
  AccountEditCell,
  VendorEditCell,
} from "../../Components/CustomEditCells";
import { DateTime } from "luxon";
import useSSEvents from "../../Hooks/useSSEvents";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import ListViewSortControl from "../../Components/ListViewSortControl";
import { transactionListViewColumn } from "./transactionListViewColumn";
import TransactionEditDialog from "./TransactionEditDialog";
import { StateContext } from "../../Context";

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
        // null clears the vendor (omitting it would leave the old one)
        vendorID: updatedRow.vendorID || null,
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

async function deleteSavedTransactions(transactionIDs) {
  await fetchWrapper({
    method: "DELETE",
    url: "transaction",
    body: { ids: transactionIDs },
  });
}

// Deletes saved rows in one request (bulk delete, and its redo)
const removeSavedTransactions = (rows) =>
  deleteSavedTransactions(rows.map((row) => row.transactionID));

const isNewTransaction = (row) => Boolean(row.newRow);

async function deleteTransactionRow(row, apiRef, revalidator, history) {
  if (!row.newRow) await deleteSavedTransaction(row.transactionID);
  history.recordDelete(row);
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
  // Refreshes the balances and lookups (not the rows)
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

// The list view's sort menu: it has no column headers to sort by
const LIST_VIEW_SORTS = [
  { label: "Date, newest first", field: "transactionDate", sort: "desc" },
  { label: "Date, oldest first", field: "transactionDate", sort: "asc" },
  { label: "Amount, largest first", field: "transactionAmt", sort: "desc" },
  { label: "Amount, smallest first", field: "transactionAmt", sort: "asc" },
];

function TransactionsToolbar({
  onAddRow,
  onDeleteSelected,
  onDeleteError,
  isListView,
}) {
  return (
    <Toolbar
      sx={{ gap: 1, px: isListView ? LIST_VIEW_TOOLBAR_PADDING : 1 }}
    >
      <ToolbarActionButton
        label="add row"
        Icon={Add}
        size="small"
        onClick={onAddRow}
      />
      {isListView ? (
        <ListViewSortControl options={LIST_VIEW_SORTS} />
      ) : (
        <>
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
        </>
      )}
      <ExportCsv
        render={(props) => (
          <ToolbarButton {...props} aria-label="Export CSV">
            <FileDownload fontSize="small" />
          </ToolbarButton>
        )}
      />
      <UndoRedoButtons />
      {!isListView && (
        <DeleteSelectedButton
          itemName="transaction"
          onDelete={onDeleteSelected}
          onError={onDeleteError}
        />
      )}
      <DataGridQuickFilter
        label="Search transactions"
        clearLabel="Clear transaction search"
        sx={{ marginLeft: "auto" }}
      />
    </Toolbar>
  );
}

export default function Transactions() {
  const revalidator = useRevalidator();
  const apiRef = useGridApiRef();
  const { setSnackbar } = use(StateContext);
  // Undo/redo (Premium only): edits, deletes and added rows. Steps are
  // recorded from processRowUpdate and the delete action below
  const history = useGridRowHistory(apiRef, {
    getRowId: getTransactionGridRowId,
    isNewRow: isNewTransaction,
    ignoreFields: ["newRow", "skipRowEqualCheck", "gridRowID", "id"],
    save: (row) => saveTransactionRow({ ...row, newRow: false }),
    restore: restoreDeletedTransaction,
    remove: (row) => deleteSavedTransaction(row.transactionID),
    removeMany: removeSavedTransactions,
    onChange: () => revalidator.revalidate(),
    onError: (error) =>
      setSnackbar({ children: error.message, severity: "error" }),
  });
  // Fill handle, Ctrl+D and paste on desktops (none elsewhere); see gridBulkEdit.js
  const bulkEdit = useGridBulkEdit(apiRef, history, {
    getRowId: getTransactionGridRowId,
    isNewRow: isNewTransaction,
    //TODO see deleteTransactionRow: refreshes the layout's balances
    onChange: () => revalidator.revalidate(),
    onMessage: setSnackbar,
  });
  const nextTransactionIDRef = useRef(0);
  useSSEvents(apiRef, "transaction", "transactionID");
  const { accounts, categories, vendors } = useLoaderData();
  const transactions = useRouteLoaderData(routeIds.transactionRows);
  const [tableData] = useState(transactions || []);
  // On a phone the grid shows cards, and adding and editing use a dialog.
  // dialogRow: undefined = closed, null = a new transaction, else the row
  const [dialogRow, setDialogRow] = useState();
  const { isListView, gridProps: listViewProps } = useListView(
    transactionListViewColumn,
    {
      onRowClick: (params) => setDialogRow(params.row),
      onCellKeyDown: (params, event) => {
        if (event.key === "Enter") setDialogRow(params.row);
      },
    },
  );

  const handleAddRow = () => {
    if (isListView) {
      setDialogRow(null);
      return;
    }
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
      pastedValueParser: optionPastedValueParser({
        options: accounts,
        idField: "accountID",
        nameField: "accountName",
        required: true,
        // The edit cell offers open accounts only
        isAvailable: (account) => account.endTransactionID === null,
      }),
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
      pastedValueParser: optionPastedValueParser({
        options: vendors,
        idField: "vendorID",
        nameField: "vendorName",
        isAvailable: (vendor) => !vendor.vendorDeleted,
      }),
      renderEditCell: (params) => <VendorEditCell {...params} />,
    },
    {
      field: "transactionMemo",
      headerName: "Memo",
      width: 180,
      editable: true,
      pastedValueParser: textPastedValueParser,
    },
    {
      field: "transactionPending",
      headerName: "Pending",
      type: "boolean",
      width: 50,
      editable: true,
      pastedValueParser: booleanPastedValueParser(),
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
                history,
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
        editMode="row"
        checkboxSelection={!isListView}
        checkboxSelectionVisibleOnly
        disableRowSelectionOnClick
        {...listViewProps}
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
            isListView,
            onAddRow: handleAddRow,
            onDeleteSelected: (rows) =>
              deleteGridRows(rows, {
                apiRef,
                history,
                getRowId: getTransactionGridRowId,
                isNewRow: isNewTransaction,
                removeMany: removeSavedTransactions,
                // Refreshes the balances and lookups (not the rows)
                onChange: () => revalidator.revalidate(),
              }),
            onDeleteError: (error) =>
              setSnackbar({ children: error.message, severity: "error" }),
          },
        }}
        showToolbar
        historyEventHandlers={history.historyEventHandlers}
        {...bulkEdit.gridProps}
        processRowUpdate={bulkEdit.processRowUpdate(
          async (updatedRow, originalRow) => {
            if (
              updatedRow.skipRowEqualCheck ||
              !equalRow(updatedRow, originalRow)
            ) {
              delete updatedRow.skipRowEqualCheck;
              return saveTransactionRow(updatedRow);
            } else return originalRow;
          },
        )}
        initialState={{
          sorting: {
            sortModel: [
              isListView
                ? { field: "transactionDate", sort: "desc" }
                : { field: "newRow", sort: "desc" },
            ],
          },
          columns: {
            columnVisibilityModel: {
              newRow: false,
            },
          },
        }}
      />
      {dialogRow !== undefined && (
        <TransactionEditDialog
          row={dialogRow}
          apiRef={apiRef}
          history={history}
          saveRow={saveTransactionRow}
          deleteRow={(row) =>
            deleteTransactionRow(row, apiRef, revalidator, history)
          }
          onChange={() => revalidator.revalidate()}
          onClose={() => setDialogRow(undefined)}
        />
      )}
    </Box>
  );
}
