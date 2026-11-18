import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar as DataGridToolbar,
  useGridApiRef,
} from "#mui-x/dataGrid";
import Grid from "@mui/material/Grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, CreateNewFolder, Delete } from "@mui/icons-material";
import { use, useEffect, useRef, useState } from "react";
import { currencyColumn } from "../../Components/CustomColumns";
import { currencyFormatter, monthlyBudget } from "../../utils/common";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Drawer,
  Toolbar as MaterialToolbar,
} from "@mui/material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import BudgetSettingsSidebar from "./BudgetSettingsSidebar";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { apiCallUpdateCategory } from "../../Undo/resources/category";
import { push } from "../../Undo/undoStack";
import useUndoGrid from "../../Undo/useUndoGrid";
import { StateContext } from "../../Context";
import useSSEvents from "../../Hooks/useSSEvents";

function TableToolbar({ addCategory, addHeader }) {
  return (
    <DataGridToolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <ToolbarActionButton
        label="Add Group"
        Icon={Add}
        compactIcon={CreateNewFolder}
        onClick={addHeader}
      />
      <ToolbarActionButton
        label="Add Envelope"
        Icon={Add}
        onClick={() => addCategory(2)}
      />
    </DataGridToolbar>
  );
}

// Stable fallback: a fresh [] each render would defeat the identity check below
const NO_ROWS = [];

// A group header has no categoryID, so the loader gives it a gridRowID; so
// does a row added in the grid (a temporary one it keeps for its life)
const getBudgetRowId = (row) => row.gridRowID ?? row.categoryID;
const isNewBudgetRow = (row) => Boolean(row.newRow);

// The database holds booleans as 0/1; the grid's edits make them true/false
const toGridCategory = (category) =>
  category.header
    ? category
    : { ...category, categoryHidden: Boolean(category.categoryHidden) };

// Another session's undo brought a deleted envelope back: its event holds only
// the cleared flag, so the full row comes from the server
async function fetchCategoryRow(categoryID) {
  const categories = await fetchWrapper({ url: "category" });
  const category = categories.find((row) => row.categoryID === categoryID);
  // Not the built-in envelopes (the sidebar edits Available to Budget), and
  // not one that is still deleted
  if (!category || category.catGroupID === 1 || category.categoryDeleted)
    return undefined;
  return toGridCategory(category);
}

export function BudgetSettings() {
  const apiRef = useGridApiRef();
  const isLarger = usePageMediaQuery("up", "lg");
  const {
    categories = NO_ROWS,
    categoryGroups = [],
    timeOptions = [],
  } = useLoaderData();
  const lengthByTimeOp = new Map(
    timeOptions.map((option) => [option.timeOpID, option.timeOpLength]),
  );
  // An envelope with no frequency is budgeted monthly
  const monthlyTimeOpID = timeOptions.find(
    (option) => option.timeOpLength === 12,
  )?.timeOpID;

  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();
  // The grid takes its rows from the loader once and keeps them current
  // itself (saves, deletes, undo, other sessions' events). Rows that follow
  // every loader refresh would let a refresh that started before an undo land
  // after it with older data, which makes the grid drop its undo history.
  const [tableData] = useState(() => categories.map(toGridCategory));
  // The sidebar adds up the budgets, so it follows the grid's rows
  const [sidebarRows, setSidebarRows] = useState(tableData);
  useEffect(() => {
    const api = apiRef.current;
    return api.subscribeEvent("rowsSet", () =>
      setSidebarRows(Array.from(api.getRowModels().values())),
    );
  }, [apiRef]);
  // Rows added in the grid get a temporary ID below 0 (no real ID is)
  const nextRowIDRef = useRef(0);
  useSSEvents(apiRef, "category", "categoryID", {
    isRemoved: (data) => Boolean(data.categoryDeleted),
    fetchRow: fetchCategoryRow,
  });
  // Undo and redo (the top bar): edits, added envelopes, deleted envelopes
  // (also with the balance moved), and added, renamed and deleted groups
  const history = useUndoGrid("category", apiRef, {
    getRowId: getBudgetRowId,
    isNewRow: isNewBudgetRow,
  });
  const groupHistory = useUndoGrid("catGroup", apiRef, {
    getRowId: getBudgetRowId,
    isNewRow: isNewBudgetRow,
  });

  async function addCategory(catGroupID) {
    const tempID = --nextRowIDRef.current;
    const newCategory = {
      categoryID: tempID,
      gridRowID: tempID,
      catGroupID,
      categoryBudget: 0,
      categoryHidden: false,
      timeOpID: monthlyTimeOpID,
      categoryName: "New Envelope",
      newRow: true,
    };

    // The row goes first in its group
    const rowIDs = apiRef.current.getAllRowIds();
    const index = rowIDs.findIndex((rowID) => {
      const row = apiRef.current.getRow(rowID);
      return row.catGroupID === catGroupID && !row.header;
    });
    apiRef.current.updateRows([newCategory]);
    if (index >= 0) await apiRef.current.setRowIndex(tempID, index);
    apiRef.current.startRowEditMode({
      id: tempID,
      fieldToFocus: "categoryName",
    });
  }
  function addHeader() {
    const newCatGroup = {
      gridRowID: `new-group-${--nextRowIDRef.current}`,
      categoryName: "New Group",
      newRow: true,
      header: true,
    };

    apiRef.current.updateRows([newCatGroup]);
    apiRef.current.startRowEditMode({
      id: newCatGroup.gridRowID,
      fieldToFocus: "categoryName",
    });
  }

  async function updateCategory(updatedRow) {
    const response = await apiCallUpdateCategory(updatedRow);

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      // The grid ID stays the temporary one: the row keeps its place and its
      // undo history
      updatedRow.categoryID = response.insertId;
    }

    //TODO if catGroupID changed find new location to insert in the array
    return updatedRow;
  }

  async function updateHeader(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category/group",
      body: {
        catGroupName: updatedRow.categoryName,
        catGroupID: updatedRow.newRow ? undefined : updatedRow.catGroupID,
      },
    });
    if (updatedRow.newRow) {
      // Now a saved group: renaming it again updates it, and envelopes can be
      // added to it
      updatedRow.newRow = false;
      updatedRow.catGroupID = response.insertId;
      revalidator.revalidate();
    }
    return updatedRow;
  }

  async function deleteCategory(row) {
    try {
      const response = row.newRow
        ? undefined
        : await fetchWrapper({
            method: "DELETE",
            url: "category",
            body: { id: row.categoryID, moveBalance: row.moveBalance },
          });
      if (!row.moveBalance) history.recordDelete(row);
      else if (response?.transferID)
        // One step: undo restores the envelope and deletes the balance
        // transfer the delete made (see `deleteMoved` in resources/category.js)
        push({
          resource: "category",
          kind: "deleteMoved",
          data: {
            entry: {
              id: getBudgetRowId(row),
              index: apiRef.current.getAllRowIds().indexOf(getBudgetRowId(row)),
              row: { ...row, moveBalance: undefined },
            },
            transferID: response.transferID,
          },
        });
      apiRef.current.updateRows([
        { gridRowID: getBudgetRowId(row), _action: "delete" },
      ]);
      revalidator.revalidate();
    } catch (error) {
      if (error.errorCode === 10) {
        setSelectedRow(row);
        setOpenDeleteDialog(true);
      } else {
        console.warn(error);
        setSnackbar({ children: error.message, severity: "error" });
      }
    }
  }

  // Only an empty group can be deleted (the API refuses one with envelopes);
  // a group that isn't saved yet is just removed
  async function deleteHeader(row) {
    try {
      if (!row.newRow) {
        await fetchWrapper({
          method: "DELETE",
          url: "category/group",
          body: { catGroupID: row.catGroupID },
        });
        groupHistory.recordDelete(row);
      }
      apiRef.current.updateRows([{ ...row, _action: "delete" }]);
      revalidator.revalidate();
    } catch (error) {
      console.warn(error);
      setSnackbar({ children: error.message, severity: "error" });
    }
  }

  const handleClose = () => {
    setSelectedRow(null);
    setOpenDeleteDialog(false);
  };

  const columns = [
    {
      field: "categoryName",
      headerName: "Envelope",
      type: "string",
      width: 170,
      editable: true,
      sortable: false,
    },
    {
      field: "categoryBudget",
      headerName: "Budget",
      type: "number",
      ...currencyColumn,
      width: 120,
      preProcessEditCellProps: (params) => {
        const hasError = isNaN(parseFloat(params.props.value));
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "timeOpID",
      headerName: "Frequency",
      type: "singleSelect",
      valueOptions: timeOptions,
      getOptionValue: (option) => option.timeOpID,
      getOptionLabel: (option) => option.timeOpName,
      valueGetter: (value, row) =>
        row.header ? undefined : (value ?? monthlyTimeOpID),
      width: 110,
      sortable: false,
      editable: true,
    },
    {
      field: "monthlyBudget",
      headerName: "Monthly",
      type: "number",
      width: 110,
      sortable: false,
      editable: false,
      valueGetter: (_value, row) =>
        row.header
          ? undefined
          : monthlyBudget(
              row.categoryBudget,
              lengthByTimeOp.get(row.timeOpID ?? monthlyTimeOpID),
            ),
      valueFormatter: (value) =>
        value === undefined ? "" : currencyFormatter.format(value),
    },
    {
      field: "catGroupID",
      headerName: "Category Group",
      type: "singleSelect",
      valueOptions: categoryGroups,
      getOptionValue: (value) => value.catGroupID,
      getOptionLabel: (value) => value.catGroupName,
      width: 150,
      sortable: false,
      editable: true,
      valueFormatter: () => "",
    },
    {
      field: "categoryHidden",
      headerName: "Hidden",
      type: "boolean",
      sortable: false,
      width: 75,
      editable: true,
    },
    {
      field: "Actions",
      type: "actions",
      width: 80,
      renderCell: (params) => (
        <GridActionsCell {...params}>
          {params.row.header ? (
            <GridActionsCellItem
              icon={<Add />}
              label="Envelope"
              onClick={() => addCategory(params.row.catGroupID)}
            />
          ) : (
            <GridActionsCellItem
              icon={<Delete />}
              label="Delete"
              onClick={() => {
                deleteCategory(params.row);
              }}
            />
          )}
          {params.row.header &&
            params.row.catGroupID > 2 &&
            !sidebarRows.some(
              (row) => !row.header && row.catGroupID === params.row.catGroupID,
            ) && (
              <GridActionsCellItem
                icon={<Delete />}
                label="Delete group"
                onClick={() => deleteHeader(params.row)}
              />
            )}
        </GridActionsCell>
      ),
    },
  ];

  return (
    <>
      <Grid container spacing={2} direction={"row-reverse"}>
        <Grid size={{ xs: 12, lg: 3 }}>
          {!isLarger && (
            <BudgetSettingsSidebar
              tableData={sidebarRows}
              apiCallUpdateCategory={apiCallUpdateCategory}
            />
          )}
        </Grid>

        <Grid size={{ xs: 12, lg: 9 }}>
          <StripedDataGrid
            apiRef={apiRef}
            rows={tableData}
            columns={columns}
            getRowId={getBudgetRowId}
            //autoPageSize
            autoHeight
            editMode="row"
            //checkboxSelection
            disableRowSelectionOnClick
            showToolbar
            slots={{ toolbar: TableToolbar }}
            slotProps={{
              toolbar: {
                addCategory,
                addHeader,
              },
            }}
            isCellEditable={(params) =>
              !params.row.header || params.field === "categoryName"
            }
            processRowUpdate={async (updatedRow, originalRow) => {
              if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
                if (updatedRow.header) {
                  const savedHeader = await updateHeader(updatedRow);
                  groupHistory.recordSave(savedHeader, originalRow);
                  return savedHeader;
                }
                const savedRow = await updateCategory(updatedRow);
                history.recordSave(savedRow, originalRow);
                revalidator.revalidate();
                return savedRow;
              } else return originalRow;
            }}
          />
        </Grid>
      </Grid>

      <Drawer variant={"permanent"} anchor="right" hidden={!isLarger}>
        <MaterialToolbar />
        <BudgetSettingsSidebar
          tableData={sidebarRows}
          apiCallUpdateCategory={apiCallUpdateCategory}
        />
      </Drawer>

      <Dialog
        open={openDeleteDialog}
        onClose={handleClose}
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
      >
        <DialogTitle id="alert-dialog-title">
          {"Envelope is in use"}
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="alert-dialog-description">
            This envelope cannot be deleted while it has a balance. If you wish
            to continue this balance will be moved into your &ldquo;Available to
            Budget&rdquo; envelope
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancel</Button>
          <Button
            onClick={() => {
              deleteCategory({ ...selectedRow, moveBalance: true });
              handleClose();
            }}
            autoFocus
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
