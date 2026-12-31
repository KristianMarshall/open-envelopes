import {
  ExportCsv,
  GridActionsCell,
  GridActionsCellItem,
  GridRowModes,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "#mui-x/dataGrid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete, FileDownload } from "@mui/icons-material";
import { use, useRef, useState } from "react";
import MonthSelector from "../../Components/MonthSelector";
import { dataGridCurrency, formatMoney, leftText } from "../../utils/common";
import { StateContext } from "../../Context";
import { MoneyCell } from "../../Components/CustomColumns";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import AddTransactionButton from "../Transactions/AddTransactionButton";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { dashboardListViewColumn } from "./dashboardListViewColumn";
import EnvelopeDialog from "./EnvelopeDialog";
import EnvelopeEditDialog from "./EnvelopeEditDialog";
import TransferEditDialog from "../CatTransfer/TransferEditDialog";
import CoverButton from "./CoverButton";
import { CoverContext } from "./coverContext";
import WhatsLeftBar from "./WhatsLeftBar";
import { isThisMonth } from "./envelopeCardText";
import { moveMoneyDefaults } from "./moveMoney";
import useUndoGrid from "../../Undo/useUndoGrid";
import { push } from "../../Undo/undoStack";
import { AT_END } from "../../Undo/undoResources";
import {
  apiCallUpdateCategory,
  removeCategory,
} from "../../Undo/resources/category";
import { saveCategoryGroup } from "../../Undo/resources/categoryGroup";

const AVAILABLE_TO_BUDGET = 1;
// The loader gives every row a stable `gridRowID` (an envelope's ID, a group
// row's `group-<ID>`); an envelope added in the grid keeps a temporary one
const getDashboardRowId = (row) => row.gridRowID;
const isNewDashboardRow = (row) => Boolean(row.newRow);
// Height of a group's heading row in list view (px)
const GROUP_HEADING_HEIGHT = 36;

// In list view a group's heading is slimmer than an envelope's card
const listViewRowHeight = ({ model }) =>
  model.header ? GROUP_HEADING_HEIGHT : null;
// A group's heading row is grey and bold (StripedDataGrid's row tints)
const headingTint = (row) => (row.header ? "heading" : undefined);

const LIST_VIEW_SLOTS = { toolbar: ListViewToolbar };
// The getting-started tours point at the table (tours.js), in either view
const TABLE_ROOT = { "data-tour": "dashboard-table" };

// So that a row's bar, which its cell positions, spans the whole row
const tableSx = { "& .MuiDataGrid-row": { position: "relative" } };

// Available to Budget, the first row, stands out from the envelopes below it
const listViewSx = {
  ...tableSx,
  '& .MuiDataGrid-row[data-id="1"]': { backgroundColor: "action.selected" },
};

// The list view's toolbar: the default one's column, filter and pivot
// controls have nothing to act on in a list of cards
function ListViewToolbar({ onAdd }) {
  return (
    <Toolbar sx={{ gap: 1, px: LIST_VIEW_TOOLBAR_PADDING }}>
      <ToolbarActionButton
        label="Add envelope"
        Icon={Add}
        size="small"
        onClick={onAdd}
      />
      <ExportCsv
        render={(props) => (
          <ToolbarButton {...props} aria-label="Export CSV">
            <FileDownload fontSize="small" />
          </ToolbarButton>
        )}
      />
      <DataGridQuickFilter
        label="Search envelopes"
        clearLabel="Clear envelope search"
        sx={{ marginLeft: "auto" }}
      />
    </Toolbar>
  );
}

// Stable fallback: a fresh [] each render would defeat the identity check below
const NO_ROWS = [];

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const {
    /* dates, */ dashboard = NO_ROWS,
    categoryGroups = [],
    categoryGroupMap,
    endDate,
  } = useLoaderData();
  const { setSnackbar } = use(StateContext);

  const revalidator = useRevalidator();
  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(dashboard);
  const nextCategoryIDRef = useRef(dashboard.length);
  // Undo and redo (the top bar): envelope edits, adds and deletes, group
  // renames, and moved money
  const history = useUndoGrid("category", apiRef, {
    getRowId: getDashboardRowId,
    isNewRow: isNewDashboardRow,
  });
  const groupHistory = useUndoGrid("catGroup", apiRef, {
    getRowId: getDashboardRowId,
    isNewRow: isNewDashboardRow,
  });

  // Resync the grid rows when the loader data changes (adjusting state during render)
  const [prevLoaderRows, setPrevLoaderRows] = useState(dashboard);
  if (prevLoaderRows !== dashboard) {
    setPrevLoaderRows(dashboard);
    setTableData(dashboard);
  }

  // A tapped envelope opens (its categoryID; null = none). Group headings and
  // Available to Budget have nothing to open
  const [openEnvelopeID, setOpenEnvelopeID] = useState(null);
  const openEnvelope = tableData.find(
    (row) => !row.header && row.categoryID === openEnvelopeID,
  );
  // Its envelope is gone (deleted here or in another session): forget it, or
  // an undo that brings the envelope back would open it again
  if (openEnvelopeID !== null && !openEnvelope) setOpenEnvelopeID(null);
  const canOpen = (row) => row.categoryID > AVAILABLE_TO_BUDGET && !row.newRow;
  const openEnvelopeOf = (row) => {
    if (canOpen(row)) setOpenEnvelopeID(row.categoryID);
  };
  // The dialog to add or edit one: undefined = closed, null = a new envelope,
  // else the row
  const [dialogRow, setDialogRow] = useState();
  const { gridProps: listViewProps } = useListView(dashboardListViewColumn, {
    getRowHeight: listViewRowHeight,
    sx: listViewSx,
    onRowClick: (params) => openEnvelopeOf(params.row),
    onCellKeyDown: (params, event) => {
      if (event.key === "Enter") openEnvelopeOf(params.row);
    },
    slots: LIST_VIEW_SLOTS,
    slotProps: {
      root: TABLE_ROOT,
      toolbar: { onAdd: () => setDialogRow(null) },
    },
  });

  // "Cover" and "Move money": the envelope hands over to the transfer dialog
  // (undefined = closed), which saves one transfer; the grid takes the new
  // balances from the revalidated loader
  const [transferInitial, setTransferInitial] = useState();
  const available = tableData.find(
    (row) => row.categoryID === AVAILABLE_TO_BUDGET,
  )?.Balance;
  const moveMoney = (row) =>
    setTransferInitial(moveMoneyDefaults(row, available ?? 0));
  async function saveTransfer(row) {
    const response = await fetchWrapper({
      method: "POST",
      url: "envelope-transfer",
      body: {
        catTranDate: row.catTranDate.toISODate(),
        catTranAmt: row.catTranAmt,
        fromCategoryID: row.fromCategoryID,
        toCategoryID: row.toCategoryID,
        catTranMemo: row.catTranMemo,
        catTranExtra: row.catTranExtra,
      },
    });
    const saved = { ...row, catTranID: response.insertId };
    // No transfer grid is open here: the revalidation after an undo is what
    // refreshes the balances
    push({
      resource: "categoryTransfer",
      kind: "create",
      data: { entries: [{ id: saved.catTranID, index: AT_END, row: saved }] },
    });
    // The envelope as it will be: its balance here is from before the move
    const to = tableData.find((one) => one.categoryID === row.toCategoryID);
    const balance = Math.round((to.Balance + row.catTranAmt) * 100) / 100;
    setSnackbar({
      children: `Moved ${formatMoney(row.catTranAmt)}. ${to.Envelope} ${balance < 0 ? "is" : "has"} ${leftText(balance)}.`,
      severity: "success",
    });
    return saved;
  }

  // The dialog's save: a new envelope goes to the top of its group
  async function saveFromDialog(values) {
    if (dialogRow) {
      const saved = await saveCategory({ ...dialogRow, ...values });
      history.recordSave(saved, dialogRow);
      return;
    }
    const response = await apiCallUpdateCategory({ ...values, newRow: true });
    const created = {
      ...values,
      id: nextCategoryIDRef.current++,
      gridRowID: response.insertId,
      categoryID: response.insertId,
      Balance: 0,
      Activity: 0,
      "Total Budgeted": 0,
    };
    const firstOfGroup = tableData.findIndex(
      (row) => row.catGroupID === values.catGroupID && !row.header,
    );
    setTableData(
      tableData.toSpliced(
        firstOfGroup === -1 ? tableData.length : firstOfGroup,
        0,
        created,
      ),
    );
    history.recordSave(created, { newRow: true });
  }

  // The dialog's delete: a failure stays in the dialog as its error
  async function deleteFromDialog(row) {
    await removeCategory(row);
    history.recordDelete(row);
    setTableData(tableData.filter((other) => other.id !== row.id));
  }

  function addCategory(catGroupID) {
    const id = nextCategoryIDRef.current++;
    const newCategory = {
      id,
      gridRowID: `new-${id}`,
      catGroupID,
      categoryBudget: 0,
      Envelope: "New Envelope",
      newRow: true,
    };

    const newRowIndex = tableData.findIndex(
      (row) => row.catGroupID === catGroupID && !row.header,
    );

    setTableData(tableData.toSpliced(newRowIndex, 0, newCategory));

    setRowModesModel((oldModel) => ({
      ...oldModel,
      [newCategory.gridRowID]: {
        mode: GridRowModes.Edit,
        fieldToFocus: "Envelope",
      },
    }));
  }

  async function saveCategory(updatedRow) {
    const response = await apiCallUpdateCategory(updatedRow);

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      updatedRow.categoryID = response.insertId;
      updatedRow.Balance = 0;
      updatedRow.Activity = 0;
      updatedRow["Total Budgeted"] = 0;
    }

    setTableData(
      tableData.toSpliced(
        tableData.findIndex((row) => row.id === updatedRow.id),
        1,
        updatedRow,
      ),
    );
    return updatedRow;
  }

  async function saveHeader(updatedRow) {
    await saveCategoryGroup(updatedRow);
    return updatedRow;
  }

  async function deleteCategory(row) {
    try {
      //TODO: display the error message to the user
      if (row.Balance) throw new Error("Cannot delete category with balance");
      if (!row.newRow) await removeCategory(row);
      history.recordDelete(row);
      setTableData(
        tableData.toSpliced(
          tableData.findIndex((r) => r.id === row.id),
          1,
        ),
      );
    } catch (error) {
      console.error(error);
    }
  }

  const columns = [
    {
      field: "Envelope",
      headerName: "Envelope",
      type: "string",
      width: 200,
      editable: true,
      renderCell: ({ row, formattedValue, tabIndex }) => (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
          }}
        >
          {canOpen(row) ? (
            <Link
              component="button"
              type="button"
              color="inherit"
              underline="hover"
              noWrap
              tabIndex={tabIndex}
              onClick={() => openEnvelopeOf(row)}
              sx={{ font: "inherit", minWidth: 0 }}
            >
              {formattedValue}
            </Link>
          ) : (
            <Typography variant="inherit" component="span" noWrap>
              {formattedValue}
            </Typography>
          )}
          <CoverButton row={row} />
        </Box>
      ),
    },
    {
      field: "Balance",
      headerName: "Balance",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: dataGridCurrency,
      renderCell: (params) => (
        <>
          <MoneyCell {...params} />
          {/* Along the bottom of the whole row (tableSx), not only this cell */}
          <WhatsLeftBar
            row={params.row}
            sx={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
          />
        </>
      ),
      cellClassName: (params) => {
        if (params.value == null || params.value === 0) {
          return "";
        }
        return params.value < 0 ? "negative" : "positive";
      },
    },
    {
      field: "Activity",
      headerName: "Activity",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: dataGridCurrency,
      renderCell: (params) => <MoneyCell {...params} />,
    },
    {
      field: "Total Budgeted",
      headerName: "Total Budgeted",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: dataGridCurrency,
      renderCell: (params) => <MoneyCell {...params} />,
    },
    {
      field: "categoryBudget",
      headerName: "Category Budget",
      type: "number",
      width: 130,
      editable: true,
      valueFormatter: dataGridCurrency,
      renderCell: (params) => <MoneyCell {...params} />,
    },
    {
      field: "catGroupID",
      headerName: "Category Group",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: (value) => {
        if (!value) return value;
        return categoryGroupMap[value]?.catGroupName ?? value;
      },
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      renderCell: (params) => {
        if (params.row.id <= 1) return null;
        return (
          <GridActionsCell {...params}>
            {params.row.header ? (
              <GridActionsCellItem
                icon={<Add />}
                label="Envelope"
                onClick={() => addCategory(params.row.catGroupID)}
                showInMenu
              />
            ) : (
              <GridActionsCellItem
                icon={<Delete />}
                label="Delete"
                onClick={() => {
                  deleteCategory(params.row);
                }}
                showInMenu
              />
            )}
          </GridActionsCell>
        );
      },
    },
  ];

  return (
    <Grid container>
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-end",
          // In reach of a thumb on a phone, beside the month on a wide page
          justifyContent: { xs: "space-between", sm: "flex-start" },
          width: "100%",
          gap: 2,
          pb: 0.5,
        }}
      >
        <MonthSelector />
        {/* The month's own margin, so their buttons line up */}
        <AddTransactionButton sx={{ m: 0.5 }} />
      </Box>
      <CoverContext value={isThisMonth(endDate) ? moveMoney : null}>
        <StripedDataGrid
          layoutId="dashboard"
          getRowTint={headingTint}
          apiRef={apiRef}
          rows={tableData}
          columns={columns}
          showToolbar
          //autoPageSize
          autoHeight
          editMode="row"
          //checkboxSelection
          disableRowSelectionOnClick
          slotProps={{ root: TABLE_ROOT }}
          sx={tableSx}
          {...listViewProps}
          rowModesModel={rowModesModel}
          onRowModesModelChange={(newModel) => setRowModesModel(newModel)}
          getRowId={getDashboardRowId}
          processRowUpdate={async (updatedRow, originalRow) => {
            if (updatedRow.header) {
              const savedHeader = await saveHeader(updatedRow);
              groupHistory.recordSave(savedHeader, originalRow);
              return savedHeader;
            }
            const savedRow = await saveCategory(updatedRow);
            history.recordSave(savedRow, originalRow);
            return savedRow;
          }}
          initialState={{
            columns: {
              columnVisibilityModel: {
                catGroupID: false,
              },
            },
          }}
        />
      </CoverContext>
      {openEnvelope && (
        <EnvelopeDialog
          row={openEnvelope}
          onEdit={() => setDialogRow(openEnvelope)}
          onMoveMoney={() => moveMoney(openEnvelope)}
          onClose={() => setOpenEnvelopeID(null)}
        />
      )}
      {dialogRow !== undefined && (
        <EnvelopeEditDialog
          apiRef={apiRef}
          row={dialogRow}
          groups={categoryGroups.filter(
            (group) => group.catGroupID !== AVAILABLE_TO_BUDGET,
          )}
          onSave={saveFromDialog}
          onDelete={deleteFromDialog}
          onClose={() => setDialogRow(undefined)}
        />
      )}
      {transferInitial !== undefined && (
        <TransferEditDialog
          row={null}
          title="Move money"
          initial={transferInitial}
          saveRow={saveTransfer}
          onChange={() => revalidator.revalidate()}
          onClose={() => setTransferInitial(undefined)}
        />
      )}
    </Grid>
  );
}
