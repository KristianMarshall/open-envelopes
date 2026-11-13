import {
  ExportCsv,
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "#mui-x/dataGrid";
import { useGridRowHistory } from "#mui-x/gridHistory";
import { fetchWrapper } from "../../utils/api";
import {
  useLoaderData,
  useRevalidator,
  useRouteLoaderData,
} from "react-router";
import { routeIds } from "../../Routes/routes";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete, FileDownload, Paid } from "@mui/icons-material";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Snackbar,
} from "@mui/material";
import { useRef, useState } from "react";
import { currencyFormatter, equalRow } from "../../utils/common";
import { currencyColumn } from "../../Components/CustomColumns";
import { dateColumn, categoryColumn } from "../../Components/CustomColumns";
import { DateTime } from "luxon";
import { Stack } from "@mui/system";
import useSSEvents from "../../Hooks/useSSEvents";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import UndoRedoButtons from "../../Components/UndoRedoButtons";
import DeleteSelectedButton from "../../Components/DeleteSelectedButton";
import deleteGridRows from "../../utils/deleteGridRows";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import ListViewSortControl from "../../Components/ListViewSortControl";
import { transferListViewColumn } from "./transferListViewColumn";
import TransferEditDialog from "./TransferEditDialog";

// The list view's sort menu: it has no column headers to sort by
const LIST_VIEW_SORTS = [
  { label: "Date, newest first", field: "catTranDate", sort: "desc" },
  { label: "Date, oldest first", field: "catTranDate", sort: "asc" },
  { label: "Amount, largest first", field: "catTranAmt", sort: "desc" },
  { label: "Amount, smallest first", field: "catTranAmt", sort: "asc" },
];

const getCatTransferRowId = (row) => row.gridRowID ?? row.catTranID;

const toISODate = (date) =>
  DateTime.isDateTime(date) ? date.toISODate() : date;

// The hidden "New Row" column is the grid's only sort (descending). Its
// comparator orders rows like the server does (date, then ID, newest first),
// with rows added in the grid on top. Rows that arrive later (Got Paid, other
// sessions' inserts) are appended to the grid's rows, and this puts them where
// they belong instead of on the last page. MUI inverts a descending
// comparator, so this one is written for ascending order.
const compareTransfers = (_a, _b, paramsA, paramsB) => {
  const a = paramsA.api.getRow(paramsA.id);
  const b = paramsB.api.getRow(paramsB.id);
  return (
    Number(Boolean(a.newRow)) - Number(Boolean(b.newRow)) ||
    String(toISODate(a.catTranDate)).localeCompare(
      String(toISODate(b.catTranDate)),
    ) ||
    a.catTranID - b.catTranID
  );
};

// Adds the transfers the grid doesn't have yet, e.g. the ones "Got Paid"
// made. Returns the ones it added
function addNewTransfers(apiRef, transfers) {
  // Match on catTranID: a row added in the grid keeps its temporary grid ID
  const shown = new Set(
    apiRef.current
      .getAllRowIds()
      .map((id) => apiRef.current.getRow(id)?.catTranID),
  );
  const added = transfers.filter((transfer) => !shown.has(transfer.catTranID));
  apiRef.current.updateRows(added);
  return added;
}

// The date on the user's own clock: the server runs in UTC, so its "today"
// can be a day ahead of the user's in the evening
const localDate = () => DateTime.now().toISODate();

// The transfers Got Paid would make now
function previewAutoCatTrans() {
  return fetchWrapper({
    url: "envelope-transfer/autoTransfer",
    searchParams: { date: localDate() },
  });
}

// Makes this month's transfers; returns the created rows with their IDs
function autoCatTrans() {
  return fetchWrapper({
    method: "POST",
    url: "envelope-transfer/autoTransfer",
    body: { date: localDate() },
  });
}

async function insertCatTransferRow(
  apiRef,
  nextId,
  newRow = {
    catTranID: nextId,
    gridRowID: nextId,
    catTranDate: DateTime.now(),
    fromCategoryID: 1, //Available to Budget
    toCategoryID: "",
    catTranExtra: false,
    newRow: true,
  },
) {
  apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
  apiRef.current.updateRows([newRow]);
  apiRef.current.startRowEditMode({ id: newRow.gridRowID ?? newRow.catTranID });
}

async function saveCatTransferRow(updatedRow) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: toISODate(updatedRow.catTranDate),
        newRow: undefined,
        catTranID: undefined,
        gridRowID: undefined,
      },
    });

    updatedRow.newRow = false;
    updatedRow.catTranID = response.insertId;
  } else {
    await fetchWrapper({
      method: "PATCH",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: toISODate(updatedRow.catTranDate),
        newRow: undefined,
        gridRowID: undefined,
      },
    });
  }
  return updatedRow;
}

// Puts a deleted transfer back under its old ID (for undoing a delete)
async function restoreCatTransferRow(row) {
  await fetchWrapper({
    method: "POST",
    url: "envelope-transfer",
    body: {
      ...row,
      catTranDate: toISODate(row.catTranDate),
      newRow: undefined,
      gridRowID: undefined,
    },
  });
}

async function deleteSavedCatTransfer(catTranID) {
  await fetchWrapper({
    method: "DELETE",
    url: "envelope-transfer",
    body: { id: catTranID },
  });
}

// Deletes saved rows in one request (bulk delete, and its redo)
async function removeSavedCatTransfers(rows) {
  await fetchWrapper({
    method: "DELETE",
    url: "envelope-transfer",
    body: { ids: rows.map((row) => row.catTranID) },
  });
}

const isNewCatTransfer = (row) => Boolean(row.newRow);

async function deleteCatTransferRow(row, apiRef, revalidator, history) {
  if (!row.newRow) {
    await deleteSavedCatTransfer(row.catTranID);
    history.recordDelete(row);
    // Refreshes the balances and lookups (not the rows)
    revalidator.revalidate();
  }
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
}

//TODO: move to stripedDataGrid
function TableToolbar({
  apiRef,
  autoTransferTotal,
  gotPaidRunning,
  onGotPaid,
  onDeleteSelected,
  onDeleteError,
  isListView,
  onAddInDialog,
}) {
  const nextCatTranIDRef = useRef(0);

  return (
    <Toolbar
      sx={{
        justifyContent: "space-between",
        ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }),
      }}
    >
      <Stack direction="row" spacing={1.5}>
        <ExportCsv
          render={(props) => (
            <ToolbarButton {...props} aria-label="Export CSV">
              <FileDownload fontSize="small" />
            </ToolbarButton>
          )}
        />
        <ToolbarActionButton
          label="Add row"
          Icon={Add}
          size="small"
          onClick={() =>
            isListView
              ? onAddInDialog()
              : insertCatTransferRow(apiRef, nextCatTranIDRef.current--)
          }
        />
        {isListView && <ListViewSortControl options={LIST_VIEW_SORTS} />}
        <ToolbarActionButton
          label="Got Paid"
          Icon={Paid}
          size="small"
          description={
            autoTransferTotal > 0
              ? `Requires ${currencyFormatter.format(
                  autoTransferTotal,
                )} in Available to Budget`
              : "No transfers to make"
          }
          disabled={gotPaidRunning}
          onClick={onGotPaid}
        />
        <UndoRedoButtons />
        {!isListView && (
          <DeleteSelectedButton
            itemName="transfer"
            onDelete={onDeleteSelected}
            onError={onDeleteError}
          />
        )}
      </Stack>
      <DataGridQuickFilter
        label="Search transfers"
        clearLabel="Clear transfer search"
      />
    </Toolbar>
  );
}

export default function CatTransfer() {
  const apiRef = useGridApiRef();
  const revalidator = useRevalidator();
  useSSEvents(apiRef, "categoryTransfer", "catTranID");
  const { categories, autoTransferTotal } = useLoaderData();
  const catTransfer = useRouteLoaderData(routeIds.catTransferRows);
  const [snackbar, setSnackbar] = useState(null);
  const [gotPaidRunning, setGotPaidRunning] = useState(false);
  // Got Paid's total when Available to Budget can't cover it, waiting for the
  // user to confirm
  const [pendingGotPaid, setPendingGotPaid] = useState(null);
  const { categoryBalances } = useRouteLoaderData("sidebar");
  // The rows are the loader's at first; after that the grid keeps them current
  // (edits, SSE events, "Got Paid"). Following every loader refresh would
  // replace them with a response that can be older than an undo, and the
  // grid's undo history would discard its steps
  const [tableData] = useState(catTransfer ?? []);
  // Undo/redo (Premium only): edits, deletes, added rows and "Got Paid" (one
  // step for all its transfers)
  const history = useGridRowHistory(apiRef, {
    getRowId: getCatTransferRowId,
    isNewRow: isNewCatTransfer,
    ignoreFields: ["newRow", "gridRowID"],
    save: (row) => saveCatTransferRow({ ...row, newRow: false }),
    restore: restoreCatTransferRow,
    remove: (row) => deleteSavedCatTransfer(row.catTranID),
    removeMany: removeSavedCatTransfers,
    onChange: () => revalidator.revalidate(),
    onError: (error) =>
      setSnackbar({ children: error.message, severity: "error" }),
  });

  // On a phone the grid shows cards, and adding and editing use a dialog.
  // dialogRow: undefined = closed, null = a new transfer, else the row
  const [dialogRow, setDialogRow] = useState();
  const { isListView, gridProps: listViewProps } = useListView(
    transferListViewColumn,
    {
      onRowClick: (params) => setDialogRow(params.row),
      onCellKeyDown: (params, event) => {
        if (event.key === "Enter") setDialogRow(params.row);
      },
    },
  );

  const availableToBudget =
    categoryBalances.find((category) => category.categoryID === 1)?.Balance ??
    0;

  // Got Paid: one click at a time (the button is disabled while it runs)
  async function makeGotPaidTransfers() {
    setGotPaidRunning(true);
    try {
      const result = await autoCatTrans();
      if (result.length === 0)
        setSnackbar({ children: "No transfers to make", severity: "info" });
      else {
        history.recordAdd(addNewTransfers(apiRef, result));
        revalidator.revalidate();
      }
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
    } finally {
      setGotPaidRunning(false);
    }
  }

  // Asks first when Available to Budget has less than the transfers need
  async function handleGotPaid() {
    if (gotPaidRunning) return;
    setGotPaidRunning(true);
    let total;
    try {
      const transfers = await previewAutoCatTrans();
      if (transfers.length === 0) {
        setSnackbar({ children: "No transfers to make", severity: "info" });
        setGotPaidRunning(false);
        return;
      }
      total = transfers.reduce((sum, transfer) => sum + transfer.catTranAmt, 0);
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
      setGotPaidRunning(false);
      return;
    }
    if (availableToBudget < total) {
      setPendingGotPaid({ total });
      setGotPaidRunning(false);
    } else await makeGotPaidTransfers();
  }

  const columns = [
    {
      field: "catTranDate",
      headerName: "Date",
      ...dateColumn,
    },
    {
      field: "catTranAmt",
      headerName: "Amount",
      ...currencyColumn,
      preProcessEditCellProps: (params) => {
        const hasError =
          isNaN(parseFloat(params.props.value)) || params.props.value <= 0;
        if (hasError)
          setSnackbar({
            children: "Amount must be a number and greater than 0",
            severity: "error",
          });
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "fromCategoryID",
      headerName: "From Envelope",
      preProcessEditCellProps: (params) => {
        const hasError =
          params.otherFieldsProps.toCategoryID.value === params.props.value;
        //TODO: maybe try this for error message https://mui.com/material-ui/react-snackbar/#notistack
        if (hasError)
          setSnackbar({
            children: "Cannot transfer to same envelope",
            severity: "error",
          });
        return { ...params.props, error: hasError };
      },
      ...categoryColumn(categories),
    },
    {
      field: "toCategoryID",
      headerName: "To Envelope",
      preProcessEditCellProps: (params) => {
        const hasError =
          params.otherFieldsProps.fromCategoryID.value === params.props.value;
        return { ...params.props, error: hasError };
      },
      ...categoryColumn(categories),
    },
    {
      field: "catTranMemo",
      headerName: "Memo",
      width: 200,
      editable: true,
    },
    {
      field: "catTranExtra",
      headerName: "Extra",
      type: "boolean",
      width: 70,
      editable: true,
    },
    {
      field: "newRow",
      headerName: "New Row",
      width: 0,
      editable: false,
      hideable: false,
      sortComparator: compareTransfers,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      renderCell: (params) => (
        <GridActionsCell {...params}>
          <GridActionsCellItem
            icon={<Delete />}
            label="Delete"
            onClick={() => {
              deleteCatTransferRow(params.row, apiRef, revalidator, history);
            }}
            showInMenu
          />
        </GridActionsCell>
      ),
    },
  ];

  return (
    <>
      <StripedDataGrid
        apiRef={apiRef}
        getRowId={getCatTransferRowId}
        rows={tableData}
        columns={columns}
        showToolbar
        pageSizeOptions={[5]}
        slots={{ toolbar: TableToolbar }}
        slotProps={{
          toolbar: {
            apiRef,
            autoTransferTotal,
            gotPaidRunning,
            onGotPaid: handleGotPaid,
            isListView,
            onAddInDialog: () => setDialogRow(null),
            onDeleteSelected: (rows) =>
              deleteGridRows(rows, {
                apiRef,
                history,
                getRowId: getCatTransferRowId,
                isNewRow: isNewCatTransfer,
                removeMany: removeSavedCatTransfers,
                // Refreshes the envelope balances in the layout route
                onChange: () => revalidator.revalidate(),
              }),
            onDeleteError: (error) =>
              setSnackbar({ children: error.message, severity: "error" }),
          },
        }}
        autoPageSize
        editMode="row"
        checkboxSelection={!isListView}
        checkboxSelectionVisibleOnly
        disableRowSelectionOnClick
        {...listViewProps}
        historyEventHandlers={history.historyEventHandlers}
        processRowUpdate={async (updatedRow, originalRow) => {
          if (updatedRow.newRow || !equalRow(updatedRow, originalRow)) {
            const savedRow = await saveCatTransferRow(updatedRow);
            // Refreshes the balances and lookups (not the rows)
            revalidator.revalidate();
            history.recordSave(savedRow, originalRow);
            return savedRow;
          } else return originalRow;
        }}
        initialState={{
          sorting: {
            // List view has no headers to sort by: newest first
            sortModel: [
              isListView
                ? { field: "catTranDate", sort: "desc" }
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
        <TransferEditDialog
          row={dialogRow}
          apiRef={apiRef}
          history={history}
          saveRow={saveCatTransferRow}
          deleteRow={(row) =>
            deleteCatTransferRow(row, apiRef, revalidator, history)
          }
          onChange={() => revalidator.revalidate()}
          onClose={() => setDialogRow(undefined)}
        />
      )}
      <Dialog
        open={!!pendingGotPaid}
        onClose={() => setPendingGotPaid(null)}
        aria-labelledby="got-paid-dialog-title"
        aria-describedby="got-paid-dialog-description"
      >
        <DialogTitle id="got-paid-dialog-title">
          Available to Budget is short
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="got-paid-dialog-description">
            {`Available to Budget has ${currencyFormatter.format(
              availableToBudget,
            )}; Got Paid needs ${currencyFormatter.format(
              pendingGotPaid?.total ?? 0,
            )}. Transfer anyway?`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingGotPaid(null)}>Cancel</Button>
          <Button
            autoFocus
            onClick={() => {
              setPendingGotPaid(null);
              makeGotPaidTransfers();
            }}
          >
            Transfer anyway
          </Button>
        </DialogActions>
      </Dialog>
      {!!snackbar && (
        <Snackbar
          open
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          onClose={() => setSnackbar(null)}
          autoHideDuration={6000}
        >
          <Alert {...snackbar} onClose={() => setSnackbar(null)} />
        </Snackbar>
      )}
    </>
  );
}
