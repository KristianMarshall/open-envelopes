// The Portfolio's activity log: buys, sells, deposits, withdrawals,
// dividends and splits. Edited inline like Envelope Transfer (undo, other sessions'
// changes, bulk delete); a phone shows cards (list view) and edits in a
// full-screen dialog.
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { DateTime } from "luxon";
import { Add, Delete, ViewColumn } from "@mui/icons-material";
import {
  ColumnsPanelTrigger,
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "#mui-x/dataGrid";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import DeleteSelectedButton from "../../Components/DeleteSelectedButton";
import ListViewSortControl from "../../Components/ListViewSortControl";
import StripedDataGrid from "../../Components/StripedDataGrid";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { StateContext } from "../../Context";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import useSSEvents from "../../Hooks/useSSEvents";
import { useAssistantGrid } from "../../Assistant/assistantGrids";
import { HOLDING_FILTER_ID, PAGE_FILTER_ID } from "../../Assistant/gridView";
import {
  deletePortfolioActivities,
  deletePortfolioActivity,
  savePortfolioActivity,
} from "../../Undo/resources/portfolioActivity";
import { setAutoColumnVisibility } from "../../SavedLayouts/autoColumns";
import useUndoGrid from "../../Undo/useUndoGrid";
import deleteGridRows from "../../utils/deleteGridRows";
import { activityChanges, hasChanges } from "./activityChanges";
import { activityColumns, OPTIONAL_FIELDS } from "./activityColumns";
import ActivityEditDialog from "./ActivityEditDialog";
import { budgetRowUpdates, isBudgetRow } from "./budgetRows";
import { followerOf, signedAmount, usesField } from "./activityFields";
import { activityListViewColumn } from "./portfolioListViewColumns";

const getRowId = (row) => row.gridRowID ?? row.activityID;
const isNewRow = (row) => Boolean(row.newRow);

// The list view's sort menu: it has no column headers to sort by
const LIST_VIEW_SORTS = [
  { label: "Date, newest first", field: "activityDate", sort: "desc" },
  { label: "Date, oldest first", field: "activityDate", sort: "asc" },
];

const hiddenColumns = Object.fromEntries(
  [...OPTIONAL_FIELDS, "newRow"].map((field) => [field, false]),
);
const pageSizes = [10, 25, 50];

function ActivityToolbar({
  isListView,
  onAdd,
  onDeleteSelected,
  onDeleteError,
}) {
  return (
    <Toolbar
      sx={{
        gap: 1,
        ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }),
      }}
    >
      <ToolbarActionButton label="Add activity" Icon={Add} onClick={onAdd} />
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
          <DeleteSelectedButton
            itemName="activity"
            itemNamePlural="activities"
            onDelete={onDeleteSelected}
            onError={onDeleteError}
          />
        </>
      )}
      <DataGridQuickFilter
        label="Search activity"
        clearLabel="Clear activity search"
        sx={{ marginLeft: "auto" }}
      />
    </Toolbar>
  );
}

const slots = { toolbar: ActivityToolbar };

// Budget rows can't be checked, so they can't reach the bulk delete
const isRowSelectable = ({ row }) => !isBudgetRow(row);

/**
 * `activities` are the page's current activities (the grid keeps its own rows
 * from the first of them), `accountID` the account the page shows (or null
 * for all), `securityID` the holding it shows (or null for every security;
 * a new row starts with it), and `onChange(row)` runs after a save or
 * delete so the page can update its figures (and fetch prices for the row's
 * security).
 * `newActivity`, when set, is a new activity's fields to start editing (the
 * page's Add split); `onNewActivityShown()` runs once it is.
 */
export default function ActivityGrid({
  activities,
  accounts,
  securities,
  accountID,
  securityID = null,
  onChange,
  newActivity,
  onNewActivityShown,
}) {
  const apiRef = useGridApiRef();
  const { revalidate } = useRevalidator();
  const { setSnackbar } = use(StateContext);
  useSSEvents(apiRef, "portfolioActivity", "activityID");
  // Lets the budget assistant set this grid's view (filters, grouping, ...)
  const assistantGridProps = useAssistantGrid("portfolio_activity", apiRef);
  const history = useUndoGrid("portfolioActivity", apiRef, {
    getRowId,
    isNewRow,
  });
  // The rows are the loader's at first; after that the grid keeps them
  // current (edits, undo, SSE events)
  const [rows] = useState(activities);
  // Row IDs for rows added in the grid, until they are saved
  const nextTempIDRef = useRef(0);
  // Row ID -> when its amount, rate and fee were typed in its current edit
  // (`TradeEditCell`), which decides which of them the save sends
  const [typedFields] = useState(() => new Map());
  // On a phone: undefined = dialog closed, null = a new activity, else the row
  const [dialogRow, setDialogRow] = useState();

  const { isListView, gridProps } = useListView(activityListViewColumn, {
    // A budget row is edited in Transactions
    onRowClick: ({ row }) => {
      if (!isBudgetRow(row)) setDialogRow(row);
    },
    onCellKeyDown: ({ row }, event) => {
      if (event.key === "Enter" && !isBudgetRow(row)) setDialogRow(row);
    },
  });

  // A cell is edited only where the row's type uses it, and the rate only
  // for a USD security (a CAD one's is 1). A row being added can be any
  // type, so all of its cells are editable; the API clears what its type
  // doesn't use.
  const isCellEditable = useCallback(
    ({ row, field }) => {
      if (isBudgetRow(row)) return false;
      if (row.newRow) return true;
      const currency = securities.find(
        (security) => security.securityID === row.securityID,
      )?.securityCurrency;
      if (field === "activityConversionRate" && currency === "CAD")
        return false;
      return usesField(row.activityType, field);
    },
    [securities],
  );
  const showError = (error) =>
    setSnackbar({ children: error.message, severity: "error" });

  // The grid's budget rows follow the loader's (the funding envelope's
  // transactions, which can change from Transactions, another session or an
  // undo); the typed rows are the grid's own
  useEffect(() => {
    const updates = budgetRowUpdates(
      Array.from(apiRef.current.getRowModels().values()),
      activities,
    );
    if (updates.length) apiRef.current.updateRows(updates);
  }, [apiRef, activities]);

  // The page's account filter: only that account's rows, without the Account
  // column
  useEffect(() => {
    const api = apiRef.current;
    if (accountID)
      api.upsertFilterItem({
        id: PAGE_FILTER_ID,
        field: "portfolioAccountID",
        operator: "is",
        value: accountID,
      });
    else api.deleteFilterItem({ id: PAGE_FILTER_ID });
    setAutoColumnVisibility(apiRef, "portfolioAccountID", !accountID);
  }, [apiRef, accountID]);

  // The holding view's filter: only that security's rows
  useEffect(() => {
    const api = apiRef.current;
    if (securityID)
      api.upsertFilterItem({
        id: HOLDING_FILTER_ID,
        field: "securityID",
        operator: "is",
        value: securityID,
      });
    else api.deleteFilterItem({ id: HOLDING_FILTER_ID });
  }, [apiRef, securityID]);

  // Optional columns show while a row in view has a value, unless the user
  // chose otherwise in the Columns panel
  const usedFields = OPTIONAL_FIELDS.filter((field) =>
    activities.some(
      (row) =>
        row[field] != null &&
        (!accountID || row.portfolioAccountID === accountID),
    ),
  ).join();
  useEffect(() => {
    for (const field of OPTIONAL_FIELDS)
      setAutoColumnVisibility(
        apiRef,
        field,
        usedFields.split(",").includes(field),
      );
  }, [apiRef, usedFields]);

  // A new row in edit mode: a buy today, or the fields given
  const addRow = (fields) => {
    const id = nextTempIDRef.current--;
    const account = accounts.find((item) => !item.portfolioAccountHidden);
    apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
    apiRef.current.updateRows([
      {
        activityID: id,
        gridRowID: id,
        activityDate: DateTime.now().startOf("day"),
        portfolioAccountID: accountID ?? account?.portfolioAccountID,
        activityType: "buy",
        ...(securityID && { securityID }),
        ...fields,
        newRow: true,
      },
    ]);
    apiRef.current.startRowEditMode({ id });
  };

  // The page's Add split (its note about a split Yahoo lists): a new row
  // filled in for the user to check and save, or on a phone the dialog,
  // open until it closes (`editedRow` below)
  useEffect(() => {
    if (!newActivity || isListView) return;
    addRow(newActivity);
    onNewActivityShown();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per request; addRow reads the latest props
  }, [newActivity]);
  const requestedRow =
    isListView && newActivity ? { ...newActivity, newRow: true } : undefined;
  // The dialog's row: one tapped or added, else the page's Add split
  const editedRow = dialogRow !== undefined ? dialogRow : requestedRow;
  const closeDialog = () => {
    setDialogRow(undefined);
    if (requestedRow) onNewActivityShown();
  };

  const deleteRow = async (row) => {
    if (!row.newRow) {
      await deletePortfolioActivity(row);
      history.recordDelete(row);
      onChange();
    }
    apiRef.current.updateRows([{ ...row, _action: "delete" }]);
  };

  // A trade's amount and its rate or fee follow each other while the row is
  // edited; only the one typed last is sent, and the server works out the
  // other (a typed amount even when it equals the saved one, so that it
  // decides the rate or fee as it did on screen)
  const saveRow = async (updatedRow, originalRow, { rowId }) => {
    const isNew = isNewRow(updatedRow);
    const currency = securities.find(
      (security) => security.securityID === updatedRow.securityID,
    )?.securityCurrency;
    const follower = followerOf(
      updatedRow.activityType,
      currency,
      typedFields.get(rowId),
    );
    let changes;
    if (isNew)
      changes = { ...updatedRow, ...(follower && { [follower]: undefined }) };
    else {
      changes = activityChanges(
        {
          ...updatedRow,
          ...(follower && { [follower]: originalRow[follower] }),
        },
        originalRow,
      );
      const amount = updatedRow.activityAmount;
      if (follower && follower !== "activityAmount" && amount != null)
        changes.activityAmount = signedAmount(updatedRow.activityType, amount);
    }
    if (!isNew && !hasChanges(changes)) return originalRow;
    const saved = await savePortfolioActivity(updatedRow, changes);
    typedFields.delete(rowId);
    history.recordSave(saved, originalRow);
    onChange(saved);
    return saved;
  };

  // The phone's dialog: a new activity, or the fields that changed
  const saveFromDialog = async (fields) => {
    if (editedRow === null || editedRow.newRow) {
      const saved = await savePortfolioActivity({ ...fields, newRow: true });
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, { newRow: true });
      onChange(saved);
      return;
    }
    const changes = activityChanges({ ...editedRow, ...fields }, editedRow);
    if (!hasChanges(changes)) return;
    const saved = await savePortfolioActivity(editedRow, changes);
    apiRef.current.updateRows([saved]);
    history.recordSave(saved, editedRow);
    onChange(saved);
  };

  // The columns stay the same between renders; their Delete action reads the
  // latest handlers from here
  const handlersRef = useRef({});
  useEffect(() => {
    handlersRef.current = { deleteRow, showError };
  });
  const columns = useMemo(
    () =>
      activityColumns(
        accounts,
        securities,
        (params) =>
          isBudgetRow(params.row) ? null : (
            <GridActionsCell {...params}>
              <GridActionsCellItem
                icon={<Delete />}
                label="Delete"
                onClick={() => {
                  const { deleteRow, showError } = handlersRef.current;
                  deleteRow(params.row).catch(showError);
                }}
                showInMenu
              />
            </GridActionsCell>
          ),
        typedFields,
      ),
    [accounts, securities, typedFields],
  );

  return (
    <>
      <StripedDataGrid
        layoutId="portfolioActivity"
        apiRef={apiRef}
        getRowId={getRowId}
        rows={rows}
        columns={columns}
        autoHeight
        showToolbar
        slots={slots}
        slotProps={{
          toolbar: {
            isListView,
            onAdd: isListView ? () => setDialogRow(null) : () => addRow(),
            onDeleteSelected: (selected) =>
              deleteGridRows(selected, {
                apiRef,
                history,
                getRowId,
                isNewRow,
                removeMany: deletePortfolioActivities,
                onChange,
              }),
            onDeleteError: showError,
          },
        }}
        editMode="row"
        checkboxSelection={!isListView}
        checkboxSelectionVisibleOnly
        isRowSelectable={isRowSelectable}
        disableRowSelectionOnClick
        pageSizeOptions={pageSizes}
        localeText={{ noRowsLabel: "No portfolio activity" }}
        processRowUpdate={saveRow}
        onRowEditStart={({ id }) => typedFields.delete(id)}
        isCellEditable={isCellEditable}
        initialState={{
          sorting: {
            // List view has no headers to sort by: newest first
            sortModel: [
              isListView
                ? { field: "activityDate", sort: "desc" }
                : { field: "newRow", sort: "desc" },
            ],
          },
          pagination: { paginationModel: { pageSize: 10 } },
          columns: { columnVisibilityModel: hiddenColumns },
        }}
        {...assistantGridProps}
        {...gridProps}
      />
      {editedRow !== undefined && (
        <ActivityEditDialog
          apiRef={apiRef}
          row={editedRow}
          accountID={accountID}
          accounts={accounts}
          securities={securities}
          onSave={saveFromDialog}
          onDelete={
            editedRow && !editedRow.newRow
              ? () => deleteRow(editedRow)
              : undefined
          }
          onSecuritySaved={revalidate}
          onClose={closeDialog}
        />
      )}
    </>
  );
}
