import {
  Add,
  CallSplit,
  Check,
  CheckCircleOutlined,
  Close,
  Delete,
  ViewColumn,
  FilterList,
  FileDownload,
  UploadFile,
  BarChart,
} from "@mui/icons-material";
import { Box, Button } from "@mui/material";
import {
  useGridApiRef,
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  ColumnsPanelTrigger,
  FilterPanelTrigger,
  ExportCsv,
  ChartsPanelTrigger,
  GridChartsPanel,
  GridChartsIntegrationContextProvider,
  gridFilteredSortedRowIdsSelector,
  gridRowSelectionIdsSelector,
} from "#mui-x/dataGrid";
import { configurationOptions } from "#mui-x/charts";
import { useGridBulkEdit } from "#mui-x/gridBulkEdit";
import {
  deleteTransaction,
  deleteTransactions,
  saveTransactionRow,
} from "../../Undo/resources/transaction";
import { changesOf } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import usePerformUndo from "../../Undo/usePerformUndo";
import useUndoGrid from "../../Undo/useUndoGrid";
import {
  useLoaderData,
  useRevalidator,
  useRouteLoaderData,
} from "react-router";
import { routeIds } from "../../Routes/routes";
import { lazy, Suspense, use, useRef, useState } from "react";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { useAssistantGrid } from "../../Assistant/assistantGrids";
import { equalRow } from "../../utils/common";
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
  CurrencyEditCell,
  VendorEditCell,
} from "../../Components/CustomEditCells";
import { DateTime } from "luxon";
import useSSEvents from "../../Hooks/useSSEvents";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import ListViewSortControl from "../../Components/ListViewSortControl";
import { transactionListViewColumn } from "./transactionListViewColumn";
import useFillEnvelopes from "../CatTransfer/useFillEnvelopes";
import TransactionEditDialog from "./TransactionEditDialog";
import ResetViewButton from "./ResetViewButton";
import TransactionsChart from "./TransactionsChart";
import {
  CHART_ID,
  transactionMonth,
  transactionSpent,
} from "./transactionChart";
import { StateContext } from "../../Context";
import { setAutoColumnVisibility } from "../../SavedLayouts/autoColumns";
import { correctionText } from "./correctionText";
import { RowActionsContext } from "./rowActions";
import { suggestionText } from "./suggestions";
import useSuggestions from "./useSuggestions";
import TopRowsStrip from "./TopRowsStrip";
import TransactionRow from "./TransactionRow";
import useTopRows from "./useTopRows";
import DropOverlay from "./Import/DropOverlay";
import useFileDrop from "./Import/useFileDrop";

// Loaded with the first file: most visits don't import
const ImportDialog = lazy(() => import("./Import/ImportDialog"));

const getTransactionGridRowId = (row) => row.gridRowID ?? row.transactionID;

// The least height the grid keeps while the chart is open: its toolbar,
// header and footer and five rows, by the row density (MUI's 52px standard
// row, scaled)
const DENSITY_FACTORS = { compact: 0.7, standard: 1, comfortable: 1.3 };
const minGridHeight = (density) =>
  Math.round(48 + 52 + 6 * 52 * (DENSITY_FACTORS[density] ?? 1));

// Columns that start hidden (for charts and the assistant)
const HIDDEN_COLUMNS = ["newRow", "month", "spent"];

// How many rows the top of the table shows at once, just added and the open
// line each: they stay in view while the rest scrolls, so they can't take it all
const TOP_ROWS = 5;
const TOP_CARDS = 3;

const isNewTransaction = (row) => Boolean(row.newRow);

// A suggested transaction is a row at the top, not one of the table's
const isTransaction = ({ row }) => !row.suggestion;

// The grid's own choice, the rows at the top first and only the checked ones
// when there are any, without the suggested ones
const CSV_OPTIONS = {
  getRowsToExport: ({ apiRef }) => {
    const pinned = apiRef.current.state.rows.additionalRowGroups?.pinnedRows;
    const checked = gridRowSelectionIdsSelector(apiRef);
    return [
      ...(pinned?.top ?? []).map(({ id }) => id),
      ...gridFilteredSortedRowIdsSelector(apiRef),
      ...(pinned?.bottom ?? []).map(({ id }) => id),
    ].filter(
      (id) =>
        isTransaction({ row: apiRef.current.getRow(id) }) &&
        (checked.size === 0 || checked.has(id)),
    );
  },
};

const toISODate = (date) =>
  DateTime.isDateTime(date) ? date.toISODate() : date;

// The hidden "New Row" column is the grid's only sort (descending). Its
// comparator orders rows like the server does (date, then ID, newest first),
// with rows added in the grid on top, as Envelope Transfer's does: rows
// another session adds arrive through SSE and are appended to the grid's rows,
// and this puts them where they belong instead of on the last page. MUI
// inverts a descending comparator, so this one is written for ascending order.
const compareTransactions = (_a, _b, paramsA, paramsB) => {
  const a = paramsA.api.getRow(paramsA.id);
  const b = paramsB.api.getRow(paramsB.id);
  return (
    Number(Boolean(a.newRow)) - Number(Boolean(b.newRow)) ||
    String(toISODate(a.transactionDate)).localeCompare(
      String(toISODate(b.transactionDate)),
    ) ||
    a.transactionID - b.transactionID
  );
};

// A pending transaction is orange (StripedDataGrid's row tints)
const pendingTint = (row) =>
  row.transactionPending === 1 ? "warning" : undefined;

async function deleteTransactionRow(
  row,
  { apiRef, revalidator, history, onCorrected },
) {
  if (!row.newRow) {
    const { corrections } = await deleteTransaction(row);
    if (corrections?.length) onCorrected(corrections);
  }
  history.recordDelete(row);
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
  // Refreshes the balances and lookups (not the rows)
  revalidator.revalidate();
}

// Halves the row's amount and saves the other half as a new transaction, one
// undo step. The new row is saved at once (not left as an unsaved row in edit
// mode), so that the whole split can be undone and redone as one step.
async function splitTransactionRow(row, apiRef) {
  const gridRowID = getTransactionGridRowId(row);
  const rowMode = apiRef.current.getRowMode(gridRowID);
  const currentRow =
    rowMode === "edit"
      ? apiRef.current.getRowWithUpdatedValues(gridRowID)
      : row;

  if (rowMode === "edit")
    await apiRef.current.stopRowEditMode({ id: gridRowID });

  const memo = currentRow.transactionMemo?.includes("(split)")
    ? currentRow.transactionMemo
    : [currentRow.transactionMemo, "(split)"].filter(Boolean).join(" ");
  const half = Number((currentRow.transactionAmt / 2).toFixed(2));

  const original = { ...currentRow, newRow: false };
  const halved = await saveTransactionRow({
    ...original,
    transactionAmt: half,
    transactionMemo: memo,
  });
  let created;
  try {
    created = await saveTransactionRow({
      transactionDate: currentRow.transactionDate,
      // Rounded to cents: 10.01 - 5.01 is 4.999999... in floating point
      transactionAmt: Number((currentRow.transactionAmt - half).toFixed(2)),
      categoryID: currentRow.categoryID,
      accountID: currentRow.accountID,
      vendorID: currentRow.vendorID,
      transactionPending: currentRow.transactionPending,
      transactionMemo: memo,
      newRow: true,
    });
  } catch (error) {
    // Don't leave the amount halved without the other half
    await saveTransactionRow(original).catch(() => {});
    throw error;
  }

  // The new row sits right below the original (and has the green tint of a
  // new row: `newRow` is false after the save, not undefined)
  const newGridRow = { ...created, gridRowID: created.transactionID };
  const index = apiRef.current.getAllRowIds().indexOf(gridRowID) + 1;
  apiRef.current.updateRows([halved, newGridRow]);
  await apiRef.current.setRowIndex(newGridRow.gridRowID, index);
  push({
    resource: "transaction",
    kind: "split",
    data: {
      edit: {
        id: gridRowID,
        row: { ...halved },
        changes: changesOf("transaction", halved, original),
      },
      create: { id: newGridRow.gridRowID, index, row: { ...newGridRow } },
    },
  });

  apiRef.current.startRowEditMode({
    id: newGridRow.gridRowID,
    fieldToFocus: "categoryID",
  });
}

// The list view's sort menu: it has no column headers to sort by
const LIST_VIEW_SORTS = [
  { label: "Date, newest first", field: "transactionDate", sort: "desc" },
  { label: "Date, oldest first", field: "transactionDate", sort: "asc" },
  { label: "Amount, largest first", field: "transactionAmt", sort: "desc" },
  { label: "Amount, smallest first", field: "transactionAmt", sort: "asc" },
];

// What the grid is sorted by when it opens (list view has no new-row sort)
const DEFAULT_SORT = [{ field: "newRow", sort: "desc" }];
const LIST_VIEW_SORT = [{ field: "transactionDate", sort: "desc" }];

function TransactionsToolbar({
  onAddRow,
  onImportFile,
  onDeleteSelected,
  onDeleteError,
  onCloseChart,
  isListView,
  topRowsProps,
}) {
  const fileInputRef = useRef(null);
  return (
    <>
      <Toolbar sx={{ gap: 1, px: isListView ? LIST_VIEW_TOOLBAR_PADDING : 1 }}>
        <ToolbarActionButton
          label="add row"
          tour="add-transaction"
          Icon={Add}
          size="small"
          onClick={onAddRow}
        />
        <ToolbarActionButton
          label="import CSV"
          Icon={UploadFile}
          size="small"
          description="add the transactions in a file from your bank"
          onClick={() => fileInputRef.current.click()}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv,text/comma-separated-values,application/vnd.ms-excel"
          aria-label="CSV file to import"
          hidden
          onChange={(event) => {
            const [file] = event.target.files;
            event.target.value = ""; // so the same file can be chosen again
            if (file) onImportFile(file);
          }}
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
            <ChartsPanelTrigger
              render={(props) => (
                <ToolbarButton {...props} aria-label="Chart">
                  <BarChart fontSize="small" />
                </ToolbarButton>
              )}
            />
          </>
        )}
        <ResetViewButton
          defaultSortModel={isListView ? LIST_VIEW_SORT : DEFAULT_SORT}
          onCloseChart={onCloseChart}
        />
        <ExportCsv
          options={CSV_OPTIONS}
          render={(props) => (
            <ToolbarButton {...props} aria-label="Export CSV">
              <FileDownload fontSize="small" />
            </ToolbarButton>
          )}
        />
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
      <TopRowsStrip {...topRowsProps} />
    </>
  );
}

// The chart's panel (MUI's chart types and their settings)
const CHARTS_PANEL_PROPS = { schema: configurationOptions };

// The charts integration needs its context around the grid and the chart
export default function Transactions() {
  return (
    <GridChartsIntegrationContextProvider>
      <TransactionsGrid />
    </GridChartsIntegrationContextProvider>
  );
}

function TransactionsGrid() {
  const revalidator = useRevalidator();
  const apiRef = useGridApiRef();
  const { setSnackbar, density } = use(StateContext);
  // The chart strip shows once a chart type is chosen; not in list view.
  // TransactionsChart reads the charts context and reports it: the grid
  // writes that context on every column update, and a page reading it would
  // re-render with new columns, which update it again, without end.
  const [hasChart, setHasChart] = useState(false);
  // On a phone the grid shows cards, and adding and editing use a dialog.
  // dialogRow: undefined = closed, null = a new transaction, else the row
  const [dialogRow, setDialogRow] = useState();
  // The suggestion a new one starts from, if any
  const [dialogSuggestion, setDialogSuggestion] = useState(null);
  // Every transaction when a new one's dialog opened: what it starts with
  const [dialogTransactions, setDialogTransactions] = useState([]);
  const openRow = (row) => {
    setDialogSuggestion(row.suggestion ?? null);
    setDialogRow(row.suggestion ? null : row);
  };
  const { isListView, gridProps: listViewProps } = useListView(
    transactionListViewColumn,
    {
      onRowClick: (params) => openRow(params.row),
      onCellKeyDown: (params, event) => {
        if (event.key === "Enter") openRow(params.row);
      },
    },
  );
  const transactions = useRouteLoaderData(routeIds.transactionRows);
  const [tableData] = useState(transactions || []);
  const chartOpen = hasChart && !isListView;
  const lookups = useLoaderData();
  const { categoryBalances } = useRouteLoaderData("sidebar");
  const suggestions = useSuggestions(lookups, categoryBalances);
  // Rows just added, and pending or upcoming ones, are shown at the table's top.
  // Whatever finds or removes rows uses `rowsApiRef`, which knows them too
  const topRows = useTopRows(apiRef, {
    rows: tableData,
    getRowId: getTransactionGridRowId,
    pageSize: isListView ? TOP_CARDS : TOP_ROWS,
    hasChart: chartOpen,
    suggest: suggestions.suggest,
    isIntroducing: suggestions.isIntroducing,
  });
  const { rowsApiRef } = topRows;
  // Undo and redo (the top bar): steps are recorded from processRowUpdate and
  // the delete actions below
  const history = useUndoGrid("transaction", rowsApiRef, {
    getRowId: getTransactionGridRowId,
    isNewRow: isNewTransaction,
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
  const performUndo = usePerformUndo();
  // The bank file being imported, chosen in the toolbar or dropped on the page
  const [importFile, setImportFile] = useState(null);
  useSSEvents(rowsApiRef, "transaction", "transactionID");
  // Lets the budget assistant set this grid's view (filters, grouping, ...)
  const assistantGridProps = useAssistantGrid("transactions", apiRef);
  // A paycheque asks whether to fill the envelopes
  const { offerFill, fillDialog } = useFillEnvelopes();
  const { accounts, categories, vendors } = lookups;
  const draggingFile = useFileDrop(
    importFile === null && dialogRow === undefined,
    setImportFile,
  );

  // An old transaction corrects the starting balance: say so, since the
  // account's balance then doesn't move
  const showCorrections = (corrections) =>
    setSnackbar({ children: correctionText(corrections), severity: "info" });
  const saveRow = (row) => saveTransactionRow(row, showCorrections);
  const removeRow = (row) =>
    deleteTransactionRow(row, {
      apiRef: rowsApiRef,
      revalidator,
      history,
      onCorrected: showCorrections,
    });

  const clearPending = async (row) => {
    try {
      const saved = await saveRow({ ...row, transactionPending: 0 });
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, row);
      revalidator.revalidate();
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
    }
  };

  const recordAdded = (rows) => {
    history.recordAdd(rows);
    offerFill(rows);
  };

  // New transactions saved by the dialog
  const showAdded = (rows) => {
    apiRef.current.updateRows(rows);
    rows.forEach((row) => topRows.add(row.gridRowID));
    recordAdded(rows);
  };

  // Not under Just added: it takes its suggestion's place in the upcoming line
  const showAddedSuggestion = (rows) => {
    suggestions.finishIntro();
    apiRef.current.updateRows(rows);
    recordAdded(rows);
  };

  const acceptSuggestion = (row) =>
    suggestions.accept(row, async (transaction) => {
      const saved = await saveRow({ ...transaction, newRow: true });
      showAddedSuggestion([{ ...saved, gridRowID: saved.transactionID }]);
    });

  const handleImported = (data, accountName) => {
    const step = { resource: "transaction", kind: "import", data };
    push(step);
    setImportFile(null);
    revalidator.revalidate();
    const count = data.result.transactions.length;
    const message = {
      severity: "success",
      children: `${count} transaction${count === 1 ? "" : "s"} added to ${accountName}. Next time, just drop the file here.`,
      action: (
        <Button
          color="inherit"
          size="small"
          onClick={() => performUndo("undo", step)}
        >
          Undo
        </Button>
      ),
    };
    setSnackbar(message);
    offerFill(data.result.transactions, message);
  };

  const closeChart = () => {
    apiRef.current.setChartsPanelOpen(false);
    apiRef.current.updateChartDimensionsData(CHART_ID, []);
    apiRef.current.updateChartValuesData(CHART_ID, []);
    apiRef.current.setChartType(CHART_ID, "");
  };

  // A column that rows are grouped by is shown by MUI's grouping column, so
  // its own column hides while grouped (the Envelope column showed twice) and
  // comes back when the grouping is removed (hidden ones, like Month, stay so
  // unless the user chose to show them)
  // (MUI's useKeepGroupedColumnsHidden would show Month again after a chart
  // grouped by it)
  const groupedFieldsRef = useRef([]);
  const handleRowGroupingChange = (model) => {
    groupedFieldsRef.current
      .filter((field) => !model.includes(field))
      .forEach((field) =>
        setAutoColumnVisibility(apiRef, field, !HIDDEN_COLUMNS.includes(field)),
      );
    model
      .filter((field) => !groupedFieldsRef.current.includes(field))
      .forEach((field) => setAutoColumnVisibility(apiRef, field, false));
    groupedFieldsRef.current = model;
  };

  const handleAddRow = () => {
    if (isListView) {
      const api = rowsApiRef.current;
      setDialogTransactions(api.getAllRowIds().map((id) => api.getRow(id)));
      setDialogSuggestion(null);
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
    apiRef.current.updateRows([newRow]);
    topRows.add(newRow.gridRowID);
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
      renderEditCell: (params) => (
        <CurrencyEditCell {...params} isSpending={params.row.newRow === true} />
      ),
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
      // Rows with no vendor make a group of their own (MUI leaves them
      // ungrouped, which the chart can't label)
      groupingValueGetter: (value) => value ?? "",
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
      valueFormatter: (value, row) =>
        row?.suggestion ? suggestionText(row) : value,
    },
    {
      field: "transactionPending",
      headerName: "Pending",
      type: "boolean",
      width: 50,
      editable: true,
      pastedValueParser: booleanPastedValueParser(),
    },
    // Hidden, for charts and the assistant: spending per month, and spending
    // as positive amounts (see transactionChart.js)
    {
      field: "month",
      headerName: "Month",
      width: 100,
      valueGetter: (_value, row) => transactionMonth(row.transactionDate),
    },
    {
      field: "spent",
      headerName: "Spent",
      type: "number",
      width: 110,
      valueGetter: (_value, row) => transactionSpent(row.transactionAmt),
      valueFormatter: currencyColumn.valueFormatter,
      renderCell: currencyColumn.renderCell,
    },
    {
      field: "newRow",
      hideable: false,
      headerName: "New Row",
      type: "boolean",
      width: 50,
      editable: false,
      sortComparator: compareTransactions,
    },
    {
      field: "Actions",
      type: "actions",
      width: 80,
      renderCell: (params) =>
        params.row.suggestion ? (
          // Shown without pointing at the row
          <GridActionsCell {...params} style={{ opacity: 1 }}>
            <GridActionsCellItem
              icon={<Check />}
              label="Add it"
              title="Add it (double-click the row to change it first)"
              onClick={() => acceptSuggestion(params.row)}
            />
            <GridActionsCellItem
              icon={<Close />}
              label="Not this one"
              title="Not this one"
              onClick={() => suggestions.refuse(params.row)}
            />
          </GridActionsCell>
        ) : (
          <GridActionsCell {...params}>
            {params.row.transactionPending === 1 && !params.row.newRow && (
              <GridActionsCellItem
                icon={<CheckCircleOutlined />}
                label="Mark cleared"
                title="Mark cleared"
                onClick={() => clearPending(params.row)}
              />
            )}
            <GridActionsCellItem
              icon={<CallSplit />}
              label="Split"
              onClick={() => {
                splitTransactionRow(params.row, rowsApiRef).catch((error) =>
                  setSnackbar({ children: error.message, severity: "error" }),
                );
              }}
              showInMenu
            />
            <GridActionsCellItem
              icon={<Delete />}
              label="Delete"
              onClick={() => {
                removeRow(params.row);
              }}
              showInMenu
            />
          </GridActionsCell>
        ),
    },
  ];

  return (
    // With the chart open the page is a column: the chart, then the grid in
    // the height that is left (the same elements either way, so the grid
    // keeps its state)
    <Box
      sx={
        chartOpen
          ? {
              display: "flex",
              flexDirection: "column",
              height: "calc(100dvh - 104px)",
              // The grid keeps a few rows; below that the page scrolls
              overflowY: "auto",
              // The chart takes the width it is given, so it mustn't hold
              // the page at its own width beside the Accounts panel
              minWidth: 0,
            }
          : undefined
      }
    >
      <TransactionsChart
        open={chartOpen}
        onHasChartChange={setHasChart}
        onClose={closeChart}
      />
      <Box
        sx={
          chartOpen ? { flex: 1, minHeight: minGridHeight(density) } : undefined
        }
      >
        <RowActionsContext
          value={{
            clearPending,
            acceptSuggestion,
            refuseSuggestion: suggestions.refuse,
          }}
        >
          <StripedDataGrid
            layoutId="transactions"
            getRowTint={pendingTint}
            apiRef={apiRef}
            height={chartOpen ? "100%" : undefined}
            chartsIntegration
            onRowGroupingModelChange={handleRowGroupingChange}
            getRowId={getTransactionGridRowId}
            rows={tableData}
            columns={columns}
            autoPageSize
            editMode="row"
            checkboxSelection={!isListView}
            checkboxSelectionVisibleOnly
            disableRowSelectionOnClick
            isRowSelectable={isTransaction}
            isCellEditable={isTransaction}
            onCellDoubleClick={({ row, field }) => {
              // Not two quick clicks on its buttons
              if (row.suggestion && field !== "Actions") openRow(row);
            }}
            {...listViewProps}
            {...assistantGridProps}
            pinnedRows={topRows.pinnedRows}
            getRowHeight={topRows.getRowHeight}
            sx={{
              // Where the rows at the top end (a shadow takes no room from them)
              "& .MuiDataGrid-pinnedRows--top": {
                boxShadow: (theme) => `0 3px 0 ${theme.palette.divider}`,
              },
              // A suggested row, which has no checkbox (its ID: suggestions.js)
              '& [data-id^="suggested"] .MuiDataGrid-cellCheckbox::after': {
                content: '"✨"',
              },
              // Its Mark cleared button shows without pointing at the row
              "& .tint-warning .MuiDataGrid-actionsCell": { opacity: 1 },
              '& .MuiDataGrid-cell[data-field="transactionMemo"].MuiDataGrid-cell--editing .MuiInputBase-input':
                {
                  paddingLeft: "9px",
                  paddingRight: "9px",
                },
            }}
            slots={{
              row: TransactionRow,
              toolbar: TransactionsToolbar,
              chartsPanel: GridChartsPanel,
            }}
            slotProps={{
              // The getting-started tour points at the table (tours.js)
              root: { "data-tour": "transactions-table" },
              chartsPanel: CHARTS_PANEL_PROPS,
              toolbar: {
                isListView,
                topRowsProps: {
                  lines: topRows.lines,
                  isIntroducing: suggestions.isIntroducing,
                  isListView,
                  onFinishIntro: suggestions.finishIntro,
                  onToggleLine: topRows.toggleLine,
                  onLinePage: topRows.setLinePage,
                  onFinishAdded: topRows.finishAdded,
                  onAddedPage: topRows.setAddedPage,
                },
                onCloseChart: closeChart,
                onAddRow: handleAddRow,
                onImportFile: setImportFile,
                onDeleteSelected: (rows) =>
                  deleteGridRows(rows, {
                    apiRef: rowsApiRef,
                    history,
                    getRowId: getTransactionGridRowId,
                    isNewRow: isNewTransaction,
                    removeMany: async (saved) => {
                      const { corrections } = await deleteTransactions(saved);
                      if (corrections?.length) showCorrections(corrections);
                    },
                    // Refreshes the balances and lookups (not the rows)
                    onChange: () => revalidator.revalidate(),
                  }),
                onDeleteError: (error) =>
                  setSnackbar({ children: error.message, severity: "error" }),
              },
            }}
            showToolbar
            {...bulkEdit.gridProps}
            onRowEditStop={(params) => {
              // StripedDataGrid removes a new row on Escape, which the grid
              // only does for a row of its own
              if (
                params.reason === "escapeKeyDown" &&
                params.row.newRow === true
              )
                topRows.remove(params.id);
            }}
            processRowUpdate={bulkEdit.processRowUpdate(
              async (updatedRow, originalRow) => {
                if (
                  updatedRow.skipRowEqualCheck ||
                  !equalRow(updatedRow, originalRow)
                ) {
                  delete updatedRow.skipRowEqualCheck;
                  const isNew = updatedRow.newRow === true;
                  const saved = await saveRow(updatedRow);
                  if (isNew) offerFill([saved]);
                  return saved;
                } else return originalRow;
              },
            )}
            initialState={{
              // In reach while the table is wider than its room
              pinnedColumns: { right: ["Actions"] },
              sorting: {
                sortModel: isListView ? LIST_VIEW_SORT : DEFAULT_SORT,
              },
              columns: {
                columnVisibilityModel: Object.fromEntries(
                  HIDDEN_COLUMNS.map((field) => [field, false]),
                ),
              },
            }}
          />
        </RowActionsContext>
      </Box>
      {dialogRow !== undefined && (
        <TransactionEditDialog
          row={dialogRow}
          lookups={lookups}
          transactions={dialogTransactions}
          apiRef={rowsApiRef}
          history={history}
          initialValues={dialogSuggestion?.transaction}
          onAdded={dialogSuggestion ? showAddedSuggestion : showAdded}
          deleteRow={removeRow}
          onChange={() => revalidator.revalidate()}
          onClose={() => setDialogRow(undefined)}
        />
      )}
      {fillDialog}
      {draggingFile && <DropOverlay />}
      {importFile && (
        <Suspense fallback={null}>
          <ImportDialog
            file={importFile}
            onImported={handleImported}
            onClose={() => setImportFile(null)}
          />
        </Suspense>
      )}
    </Box>
  );
}
