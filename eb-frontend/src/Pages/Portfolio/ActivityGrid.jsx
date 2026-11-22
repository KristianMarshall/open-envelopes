// Activity ledger with a shared editor and one undo step per save or delete.
import { use, useState } from "react";
import { Add, Edit } from "@mui/icons-material";
import { GridActionsCell, GridActionsCellItem, Toolbar, useGridApiRef } from "#mui-x/dataGrid";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import DeleteSelectedButton from "../../Components/DeleteSelectedButton";
import StripedDataGrid from "../../Components/StripedDataGrid";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { StateContext } from "../../Context";
import useListView, { LIST_VIEW_TOOLBAR_PADDING } from "../../Hooks/useListView";
import useUndoGrid from "../../Undo/useUndoGrid";
import { deletePortfolioActivities, deletePortfolioActivity, savePortfolioActivity } from "../../Undo/resources/portfolioActivity";
import { shortDate } from "../../utils/common";
import ActivityEditDialog from "./ActivityEditDialog";
import { ActivityTypeChip } from "./PortfolioCards";
import { samePortfolioAccount } from "./portfolioData";
import { formatOwnCurrency, formatShares, formatSignedCad } from "./portfolioFormat";
import { activityListViewColumn } from "./portfolioListViewColumns";

const getRowId = (row) => row.activityID;
const isNewRow = (row) => Boolean(row.newRow);
const dateFormat = (value) => value ? shortDate(value) : "—";
const initialState = {
  sorting: { sortModel: [{ field: "activityDate", sort: "desc" }, { field: "activityID", sort: "desc" }] },
  pagination: { paginationModel: { page: 0, pageSize: 10 } },
};
const pageSizes = [10, 25, 50];
const columns = [
  { field: "activityID", type: "number", width: 65 },
  { field: "activityDate", headerName: "Activity date", width: 115, valueFormatter: dateFormat },
  { field: "accountName", headerName: "Account", width: 130 },
  { field: "activityType", headerName: "Type", width: 115, renderCell: ({ value }) => <ActivityTypeChip type={value} /> },
  { field: "securitySymbol", headerName: "Symbol", width: 110 },
  { field: "activityAmount", headerName: "Booked (CAD)", type: "number", width: 125, valueFormatter: formatSignedCad },
  { field: "activityBookingDate", headerName: "CAD booking date", width: 145, valueFormatter: dateFormat },
  { field: "activityQuantity", headerName: "Shares", type: "number", width: 90, valueFormatter: formatShares },
  { field: "activityPrice", headerName: "Fill price", type: "number", width: 105, renderCell: ({ row, value }) => formatOwnCurrency(value, row.securityCurrency, 4) },
  { field: "activityFee", headerName: "Fee", type: "number", width: 90, renderCell: ({ row, value }) => formatOwnCurrency(value, row.securityCurrency) },
  { field: "activityMemo", headerName: "Memo", flex: 1, minWidth: 120 },
];

function ActivityToolbar({ isListView, add, canAdd, removeMany, onError }) {
  return (
    <Toolbar sx={{ justifyContent: "flex-end", flexWrap: "wrap", gap: 0.5, ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }) }}>
      <ToolbarActionButton label="Add activity" Icon={Add} onClick={add} disabled={!canAdd} />
      {!isListView && <DeleteSelectedButton onDelete={removeMany} onError={onError} itemName="activity" itemNamePlural="activities" />}
      <DataGridQuickFilter label="Search activity" clearLabel="Clear activity search" />
    </Toolbar>
  );
}
const slots = { toolbar: ActivityToolbar };

export default function ActivityGrid({ rows, accounts, accountID, date, securities, onSecurityAdded, onChange, onNewSecurityActivity }) {
  const { setSnackbar } = use(StateContext);
  const [editor, setEditor] = useState(undefined);
  const [gridColumns] = useState(() => [
    {
      field: "actions", type: "actions", headerName: "Edit", width: 58,
      renderCell: (params) => (
        <GridActionsCell {...params}>
          <GridActionsCellItem icon={<Edit />} label="Edit activity" onClick={() => setEditor(params.row)} />
        </GridActionsCell>
      ),
    },
    ...columns,
  ]);
  const apiRef = useGridApiRef();
  const history = useUndoGrid("portfolioActivity", apiRef, { getRowId, isNewRow });
  const { isListView, gridProps } = useListView(activityListViewColumn, {
    onRowClick: ({ row }) => setEditor(row),
    onCellKeyDown: ({ row }, event) => {
      if (event.key === "Enter") {
        event.defaultMuiPrevented = true;
        setEditor(row);
      }
    },
  });
  const removeMany = async (selected) => {
    if (!selected.length) return;
    await deletePortfolioActivities(selected);
    history.recordDeleteMany(selected);
    apiRef.current.updateRows(selected.map((row) => ({ activityID: row.activityID, _action: "delete" })));
    onChange();
  };
  const remove = async () => {
    await deletePortfolioActivity(editor);
    history.recordDelete(editor);
    apiRef.current.updateRows([{ activityID: editor.activityID, _action: "delete" }]);
    onChange();
  };
  const save = async (body) => {
    const saved = await savePortfolioActivity({ ...(editor && { activityID: editor.activityID }), ...body, newRow: !editor });
    const row = { ...saved, accountName: accounts.find((account) => samePortfolioAccount(account.portfolioAccountID, saved.portfolioAccountID))?.portfolioAccountName };
    if (!accountID || samePortfolioAccount(accountID, row.portfolioAccountID)) apiRef.current.updateRows([row]);
    else if (editor) apiRef.current.updateRows([{ activityID: editor.activityID, _action: "delete" }]);
    history.recordSave(row, editor ?? { newRow: true });
    onChange();
    if (row.securityID && (row.securityID !== editor?.securityID || row.activityDate !== editor?.activityDate)) onNewSecurityActivity();
  };
  return (
    <>
      <StripedDataGrid
        apiRef={apiRef} rows={rows} columns={gridColumns} getRowId={getRowId} autoHeight
        checkboxSelection={!isListView} checkboxSelectionVisibleOnly disableRowSelectionOnClick
        showToolbar slots={slots} slotProps={{ toolbar: {
          isListView, add: () => setEditor(null), canAdd: accounts.length > 0, removeMany,
          onError: (error) => setSnackbar({ children: error.message, severity: "error" }),
        } }}
        columnVisibilityModel={{ activityID: false, accountName: !accountID, actions: !isListView }}
        initialState={initialState} pageSizeOptions={pageSizes}
        onCellDoubleClick={({ row }) => setEditor(row)}
        localeText={{ noRowsLabel: "No portfolio activity" }}
        {...gridProps}
      />
      {editor !== undefined && <ActivityEditDialog row={editor} date={date} accountID={accountID} accounts={accounts}
        securities={securities} onSecurityAdded={onSecurityAdded} isListView={isListView}
        onSave={save} onDelete={editor ? remove : undefined} onClose={() => setEditor(undefined)} />}
    </>
  );
}
