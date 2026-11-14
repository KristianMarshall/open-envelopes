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
import { useRef, useState } from "react";
import MonthSelector from "../../Components/MonthSelector";
import { dataGridCurrency } from "../../utils/common";
import Grid from "@mui/material/Grid";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { dashboardListViewColumn } from "./dashboardListViewColumn";
import EnvelopeEditDialog from "./EnvelopeEditDialog";
import TransferEditDialog from "../CatTransfer/TransferEditDialog";
import { moveMoneyDefaults } from "./moveMoney";

const AVAILABLE_TO_BUDGET = 1;
// Height of a group's heading row in list view (px)
const GROUP_HEADING_HEIGHT = 36;

// In list view a group's heading is slimmer than an envelope's card
const listViewRowHeight = ({ model }) =>
  model.header ? GROUP_HEADING_HEIGHT : null;

const LIST_VIEW_SLOTS = { toolbar: ListViewToolbar };

// Available to Budget, the first row, stands out from the envelopes below it
const listViewSx = {
  '& .MuiDataGrid-row[data-id="0"]': { backgroundColor: "action.selected" },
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
  const { /* dates, */ dashboard = NO_ROWS, categoryGroups = [] } = useLoaderData();

  const revalidator = useRevalidator();
  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(dashboard);
  const nextCategoryIDRef = useRef(dashboard.length);

  // Resync the grid rows when the loader data changes (adjusting state during render)
  const [prevLoaderRows, setPrevLoaderRows] = useState(dashboard);
  if (prevLoaderRows !== dashboard) {
    setPrevLoaderRows(dashboard);
    setTableData(dashboard);
  }

  // On a phone the grid shows cards, and adding and editing use a dialog.
  // dialogRow: undefined = closed, null = a new envelope, else the row.
  // Group headings and Available to Budget have nothing to edit there
  const [dialogRow, setDialogRow] = useState();
  const openDialogFor = (row) => {
    if (!row.header && row.categoryID !== AVAILABLE_TO_BUDGET)
      setDialogRow(row);
  };
  const { gridProps: listViewProps } = useListView(
    dashboardListViewColumn,
    {
      getRowHeight: listViewRowHeight,
      sx: listViewSx,
      onRowClick: (params) => openDialogFor(params.row),
      onCellKeyDown: (params, event) => {
        if (event.key === "Enter") openDialogFor(params.row);
      },
      slots: LIST_VIEW_SLOTS,
      slotProps: { toolbar: { onAdd: () => setDialogRow(null) } },
    },
  );

  // "Move money here": the envelope dialog hands over to the transfer dialog
  // (undefined = closed), which saves one transfer; the grid takes the new
  // balances from the revalidated loader
  const [transferInitial, setTransferInitial] = useState();
  const moveMoneyHere = (row) => {
    setDialogRow(undefined);
    setTransferInitial(moveMoneyDefaults(row));
  };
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
    return { ...row, catTranID: response.insertId };
  }

  // The dialog's save: a new envelope goes to the top of its group
  async function saveFromDialog(values) {
    if (dialogRow) {
      await saveCategory({ ...dialogRow, ...values });
      return;
    }
    const response = await fetchWrapper({
      method: "POST",
      url: "category",
      body: {
        categoryName: values.Envelope,
        categoryBudget: values.categoryBudget,
        catGroupID: values.catGroupID,
      },
    });
    const created = {
      ...values,
      id: nextCategoryIDRef.current++,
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
  }

  // The dialog's delete: a failure stays in the dialog as its error
  async function deleteFromDialog(row) {
    await fetchWrapper({
      method: "DELETE",
      url: "category",
      body: { id: row.categoryID },
    });
    setTableData(tableData.filter((other) => other.id !== row.id));
  }

  function addCategory(catGroupID) {
    const newCategory = {
      id: nextCategoryIDRef.current++,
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
      [newCategory.id]: {
        mode: GridRowModes.Edit,
        fieldToFocus: "Envelope",
      },
    }));
  }

  async function saveCategory(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category",
      body: {
        categoryID: updatedRow.categoryID,
        categoryName: updatedRow.Envelope,
        categoryBudget: updatedRow.categoryBudget,
        catGroupID: updatedRow.catGroupID,
      },
    });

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
    await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category/group",
      body: {
        catGroupName: updatedRow.Envelope,
        catGroupID: updatedRow.catGroupID,
      },
    });
    return updatedRow;
  }

  function deleteCategory(row) {
    try {
      //TODO: display the error message to the user
      if (row.Balance) throw new Error("Cannot delete category with balance");
      if (!row.newRow)
        fetchWrapper({
          method: "DELETE",
          url: "category",
          body: { id: row.categoryID },
        });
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
      width: 170,
      editable: true,
    },
    {
      field: "Balance",
      headerName: "Balance",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: dataGridCurrency,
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
    },
    {
      field: "Total Budgeted",
      headerName: "Total Budgeted",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: dataGridCurrency,
    },
    {
      field: "categoryBudget",
      headerName: "Category Budget",
      type: "number",
      width: 130,
      editable: true,
      valueFormatter: dataGridCurrency,
    },
    {
      field: "catGroupID",
      headerName: "Category Group",
      type: "number",
      width: 130,
      editable: false,
      valueFormatter: (value) => {
        if (!value) return value;
        return categoryGroups[value - 1].catGroupName;
      },
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      renderCell: (params) => {
        if (params.id <= 1) return null;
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
      <MonthSelector />
      <StripedDataGrid
        apiRef={apiRef}
        rows={tableData}
        columns={columns}
        showToolbar
        //autoPageSize
        autoHeight
        editMode="row"
        //checkboxSelection
        disableRowSelectionOnClick
        {...listViewProps}
        rowModesModel={rowModesModel}
        onRowModesModelChange={(newModel) => setRowModesModel(newModel)}
        processRowUpdate={(updatedRow) => {
          if (updatedRow.header) return saveHeader(updatedRow);
          else return saveCategory(updatedRow);
        }}
        initialState={{
          columns: {
            columnVisibilityModel: {
              catGroupID: false,
            },
          },
        }}
      />
      {dialogRow !== undefined && (
        <EnvelopeEditDialog
          row={dialogRow}
          groups={categoryGroups.filter(
            (group) => group.catGroupID !== AVAILABLE_TO_BUDGET,
          )}
          onSave={saveFromDialog}
          onDelete={deleteFromDialog}
          onMoveMoney={moveMoneyHere}
          onClose={() => setDialogRow(undefined)}
        />
      )}
      {transferInitial !== undefined && (
        <TransferEditDialog
          row={null}
          initial={transferInitial}
          saveRow={saveTransfer}
          onChange={() => revalidator.revalidate()}
          onClose={() => setTransferInitial(undefined)}
        />
      )}
    </Grid>
  );
}
