import {
  FormulaBar,
  formulaFeature,
  GRID_FORMULA_FUNCTIONS,
  GridActionsCell,
  GridActionsCellItem,
  gridCellFormulaResultSelector,
  Toolbar as DataGridToolbar,
  useGridApiRef,
} from "#mui-x/dataGrid";
import Grid from "@mui/material/Grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, CreateNewFolder, Delete } from "@mui/icons-material";
import { use, useEffect, useMemo, useRef, useState } from "react";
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
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import { budgetListViewColumn } from "./budgetListViewColumn";
import BudgetEnvelopeDialog from "./BudgetEnvelopeDialog";
import BudgetGroupDialog from "./BudgetGroupDialog";
import {
  budgetFromFormulaResult,
  isFormula,
  payFunctions,
  unsupportedFormulaPart,
} from "./budgetFormula";
import { insertCellReference } from "./formulaPointMode";

function TableToolbar({ addCategory, addHeader, isListView }) {
  return (
    <DataGridToolbar
      sx={{
        justifyContent: "flex-end",
        gap: 2,
        ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }),
      }}
    >
      {!isListView && <FormulaBar style={{ flex: 1 }} />}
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

// Height of a group's heading row in list view (px)
const GROUP_HEADING_HEIGHT = 36;
// In list view a group's heading is slimmer than an envelope's card
const listViewRowHeight = ({ model }) =>
  model.header ? GROUP_HEADING_HEIGHT : null;

// Stable fallback: a fresh [] each render would defeat the identity check below
const NO_ROWS = [];

// A group header has no categoryID, so the loader gives it a gridRowID; so
// does a row added in the grid (a temporary one it keeps for its life)
const getBudgetRowId = (row) => row.gridRowID ?? row.categoryID;
const isNewBudgetRow = (row) => Boolean(row.newRow);

// The Budget column's field: the formula text (a formula's result and a plain
// number are in `categoryBudget`, see budgetFormula.js). The grid reads a
// formula from the row's own field, so the column sits on the formula's field
// and its `valueGetter` shows the number when there is no formula
const BUDGET_FIELD = "categoryBudgetFormula";
// Both stay the same function for the grid's life (see `getters` below)
const budgetGetter = (value, row) => value ?? row.categoryBudget;
// A typed number replaces the formula, as in a spreadsheet; a typed formula
// never gets here (the formula feature stores it itself)
const budgetSetter = (value, row) =>
  value === row.categoryBudget
    ? row
    : { ...row, categoryBudget: value, categoryBudgetFormula: null };

// The formula feature isn't in the grid unless it is handed over
const FEATURE_DEPENDENCIES = { formula: formulaFeature };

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
    paycheque,
  } = useLoaderData();
  const lengthByTimeOp = useMemo(
    () =>
      new Map(
        timeOptions.map((option) => [option.timeOpID, option.timeOpLength]),
      ),
    [timeOptions],
  );
  // An envelope with no frequency is budgeted monthly
  const monthlyTimeOpID = timeOptions.find(
    (option) => option.timeOpLength === 12,
  )?.timeOpID;

  // The formula feature works every formula out again when a column's
  // `valueGetter` is a new function, so these change only when the
  // frequencies do (`columns` itself is made again each render, as before).
  const getters = useMemo(
    () => ({
      frequency: (value, row) =>
        row.header ? undefined : (value ?? monthlyTimeOpID),
      // Of the evaluated budget: a formula row's `categoryBudget` is its last
      // saved result
      monthly: (_value, row, _column, apiRef) =>
        row.header
          ? undefined
          : monthlyBudget(
              apiRef.current.getRowValue(
                row,
                apiRef.current.getColumn(BUDGET_FIELD),
              ),
              lengthByTimeOp.get(row.timeOpID ?? monthlyTimeOpID),
            ),
    }),
    [lengthByTimeOp, monthlyTimeOpID],
  );

  // PAYCHECK() and INCOME() in a budget formula: the pay as saved in the sidebar
  const paychequeBudget = paycheque?.categoryBudget ?? 0;
  const paychequeLength = lengthByTimeOp.get(paycheque?.timeOpID);
  const formulaFunctions = useMemo(
    () => ({
      ...GRID_FORMULA_FUNCTIONS,
      ...payFunctions({
        paycheque: paychequeBudget,
        monthlyIncome: monthlyBudget(paychequeBudget, paychequeLength),
      }),
    }),
    [paychequeBudget, paychequeLength],
  );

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

  // The row goes first in its group
  async function addRowToGroup(newRow) {
    const index = apiRef.current.getAllRowIds().findIndex((rowID) => {
      const row = apiRef.current.getRow(rowID);
      return row.catGroupID === newRow.catGroupID && !row.header;
    });
    apiRef.current.updateRows([newRow]);
    if (index >= 0)
      await apiRef.current.setRowIndex(getBudgetRowId(newRow), index);
  }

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

    await addRowToGroup(newCategory);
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

  // A formula's result is worked out by the grid, so the row goes into the
  // grid first and the result is read back. It is saved as the budget, rounded
  // to cents; a result that isn't a number (a circular reference, dividing by
  // zero, a reference to an envelope that is gone) puts the old row back and
  // refuses the save, as an invalid amount is.
  async function withFormulaResult(row, originalRow) {
    const unsupported = unsupportedFormulaPart(row.categoryBudgetFormula);
    if (unsupported) throw new Error(unsupported);
    apiRef.current.updateRows([row]);
    // Let the grid's formula pass run before the result is read
    await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      const result = gridCellFormulaResultSelector(apiRef, {
        id: getBudgetRowId(row),
        field: BUDGET_FIELD,
      });
      return { ...row, categoryBudget: budgetFromFormulaResult(result) };
    } catch (error) {
      apiRef.current.updateRows([originalRow]);
      throw error;
    }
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

  // On a phone the grid shows cards, and adding and editing use dialogs.
  // Each state: undefined = closed, null = a new one, else the row.
  const [envelopeDialogRow, setEnvelopeDialogRow] = useState();
  const [groupDialogRow, setGroupDialogRow] = useState();
  const openDialogFor = (row) =>
    row.header ? setGroupDialogRow(row) : setEnvelopeDialogRow(row);
  const { isListView, gridProps: listViewProps } = useListView(
    budgetListViewColumn,
    {
      getRowHeight: listViewRowHeight,
      onRowClick: (params) => openDialogFor(params.row),
      onCellKeyDown: (params, event) => {
        if (event.key === "Enter") openDialogFor(params.row);
      },
    },
  );

  async function saveEnvelopeFromDialog(values) {
    const original = envelopeDialogRow;
    if (original) {
      // A typed budget replaces the formula
      const budgetChanged =
        values.categoryBudget !== (original.categoryBudget ?? 0);
      const saved = await updateCategory({
        ...original,
        ...values,
        ...(budgetChanged && { categoryBudgetFormula: null }),
      });
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, original);
    } else {
      const tempID = --nextRowIDRef.current;
      const saved = await updateCategory({
        ...values,
        categoryID: tempID,
        gridRowID: tempID,
        newRow: true,
      });
      await addRowToGroup(saved);
      history.recordSave(saved, { newRow: true });
    }
    revalidator.revalidate();
  }

  async function saveGroupFromDialog(name) {
    const original = groupDialogRow;
    if (original) {
      const saved = await updateHeader({ ...original, categoryName: name });
      apiRef.current.updateRows([saved]);
      groupHistory.recordSave(saved, original);
    } else {
      const saved = await updateHeader({
        gridRowID: `new-group-${--nextRowIDRef.current}`,
        categoryName: name,
        header: true,
        newRow: true,
      });
      apiRef.current.updateRows([saved]);
      groupHistory.recordSave(saved, { newRow: true });
    }
    revalidator.revalidate();
  }

  // A group can only be deleted while it has no envelopes (and not the
  // built-in ones), as on the desktop grid
  const canDeleteGroup = (row) =>
    row.catGroupID > 2 &&
    !sidebarRows.some(
      (other) => !other.header && other.catGroupID === row.catGroupID,
    );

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
      field: BUDGET_FIELD,
      headerName: "Budget",
      ...currencyColumn,
      // A text column, so the editor takes a typed `=` (a number input drops
      // it); the amounts it holds are numbers
      type: "string",
      align: "right",
      headerAlign: "right",
      valueParser: (text) => Number(String(text).replace(/[$,]/g, "")),
      // MUI's formula editor needs the grid's own cell editor: a custom one
      // (the calculator in `CurrencyEditCell`) turns it off
      renderEditCell: undefined,
      allowFormulas: true,
      valueGetter: budgetGetter,
      valueSetter: budgetSetter,
      width: 120,
      sortable: false,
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
      valueGetter: getters.frequency,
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
      valueGetter: getters.monthly,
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
          {params.row.header && canDeleteGroup(params.row) && (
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

        <Grid
          size={{ xs: 12, lg: 9 }}
          onMouseDownCapture={(event) =>
            insertCellReference(event, apiRef, {
              budgetField: BUDGET_FIELD,
              monthlyField: "monthlyBudget",
            })
          }
        >
          <StripedDataGrid
            apiRef={apiRef}
            rows={tableData}
            columns={columns}
            getRowId={getBudgetRowId}
            featureDependencies={FEATURE_DEPENDENCIES}
            formulaFunctions={formulaFunctions}
            formulaA1Notation
            //autoPageSize
            autoHeight
            editMode="row"
            //checkboxSelection
            disableRowSelectionOnClick
            showToolbar
            slots={{ toolbar: TableToolbar }}
            slotProps={{
              toolbar: isListView
                ? {
                    addCategory: () => setEnvelopeDialogRow(null),
                    addHeader: () => setGroupDialogRow(null),
                    isListView,
                  }
                : { addCategory, addHeader },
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
                const savedRow = await updateCategory(
                  isFormula(updatedRow.categoryBudgetFormula)
                    ? await withFormulaResult(updatedRow, originalRow)
                    : updatedRow,
                );
                history.recordSave(savedRow, originalRow);
                revalidator.revalidate();
                return savedRow;
              } else return originalRow;
            }}
            {...listViewProps}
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

      {envelopeDialogRow !== undefined && (
        <BudgetEnvelopeDialog
          row={envelopeDialogRow}
          groups={categoryGroups}
          timeOptions={timeOptions}
          monthlyTimeOpID={monthlyTimeOpID}
          onSave={saveEnvelopeFromDialog}
          onDelete={deleteCategory}
          onClose={() => setEnvelopeDialogRow(undefined)}
        />
      )}
      {groupDialogRow !== undefined && (
        <BudgetGroupDialog
          row={groupDialogRow}
          onSave={saveGroupFromDialog}
          onDelete={
            groupDialogRow && canDeleteGroup(groupDialogRow)
              ? deleteHeader
              : undefined
          }
          onClose={() => setGroupDialogRow(undefined)}
        />
      )}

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
