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
import { DateTime } from "luxon";
import Grid from "@mui/material/Grid";
import { fetchWrapper } from "../../utils/api";
import { countLimit } from "../../utils/countLimit";
import { LIMITS } from "../../utils/limits";
import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, CreateNewFolder, Delete } from "@mui/icons-material";
import {
  use,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { currencyColumn, MoneyCell } from "../../Components/CustomColumns";
import { NameEditCell } from "../../Components/CustomEditCells";
import { currencyFormatter, monthlyBudget } from "../../utils/common";
import { monthlyPay } from "../../utils/paydays";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Drawer,
} from "@mui/material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import BudgetSettingsSidebar from "./BudgetSettingsSidebar";
import { CORNER_BUTTON_ROOM } from "../../Components/GettingStarted/cornerButtonRoom";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { apiCallUpdateCategory } from "../../Undo/resources/category";
import { push } from "../../Undo/undoStack";
import { changesOf } from "../../Undo/undoResources";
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
  formatBudget,
  formulaProblem,
  parseBudgetText,
  payFunctions,
  unsupportedFormulaPart,
} from "./budgetFormula";
import { insertCellReference } from "./formulaPointMode";
import { saveBudgets, settleBudgets } from "./budgetDependents";
import { misplacedIndex, targetIndex } from "./budgetRowOrder";
import { rejectPastedValue } from "../../utils/pasteRejections";
import { SETTINGS_TABLE_WIDTH } from "./settingsTableWidth";

function TableToolbar({ addCategoryToFirstGroup, addHeader, isListView }) {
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
        tour="add-envelope"
        Icon={Add}
        onClick={addCategoryToFirstGroup}
      />
    </DataGridToolbar>
  );
}

// Height of a group's heading row in list view (px)
const GROUP_HEADING_HEIGHT = 36;
// In list view a group's heading is slimmer than an envelope's card
const listViewRowHeight = ({ model }) =>
  model.header ? GROUP_HEADING_HEIGHT : null;
// A group's heading row is grey and bold (StripedDataGrid's row tints)
const headingTint = (row) => (row.header ? "heading" : undefined);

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
// A typed number replaces the formula, as in a spreadsheet, even one that is
// the formula's own result; a typed formula never gets here (the formula
// feature stores it itself)
const budgetSetter = (value, row) => ({
  ...row,
  categoryBudget: value,
  categoryBudgetFormula: null,
});
// A typed number, else null (never NaN, which the editor would show); an
// empty or invalid budget is refused, as it was before (see the column's
// `preProcessEditCellProps`)
const budgetParser = (text) => parseBudgetText(text);
const budgetPastedValueParser = (text, _row, colDef) =>
  parseBudgetText(text) ?? rejectPastedValue(colDef, "is not a number");
// What the formula functions above read, and the id of the row for the
// dependents (see budgetDependents.js)
const BUDGET_ROWS = { field: BUDGET_FIELD, getRowId: getBudgetRowId };
// Available to Budget: its budget is the pay, its frequency how often
const PAY_CATEGORY_ID = 1;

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
      // Of the evaluated budget, or of the stored one (a formula row's last
      // saved result) while the formula is an error (`#REF!`), which is what
      // Got Paid uses meanwhile; not $0.00
      monthly: (_value, row, _column, apiRef) => {
        if (row.header) return undefined;
        const evaluated = apiRef.current.getRowValue(
          row,
          apiRef.current.getColumn(BUDGET_FIELD),
        );
        return monthlyBudget(
          Number.isFinite(evaluated) ? evaluated : row.categoryBudget,
          lengthByTimeOp.get(row.timeOpID ?? monthlyTimeOpID),
        );
      },
    }),
    [lengthByTimeOp, monthlyTimeOpID],
  );

  // PAYCHECK() and INCOME() in a budget formula: the pay as saved in the sidebar
  const paychequeBudget = paycheque?.categoryBudget ?? 0;
  const incomeOf = (pay) =>
    monthlyPay({ ...pay, timeOpLength: lengthByTimeOp.get(pay?.timeOpID) });
  const monthlyIncome = incomeOf(paycheque);
  const formulaFunctions = useMemo(
    () => ({
      ...GRID_FORMULA_FUNCTIONS,
      ...payFunctions({ paycheque: paychequeBudget, monthlyIncome }),
    }),
    [paychequeBudget, monthlyIncome],
  );

  // The grid takes new formula functions in its own effect and works every
  // formula out again there; this effect runs after it (a parent's effects
  // follow its children's), so what waits here sees the new results.
  const functionsAppliedRef = useRef([]);
  useEffect(() => {
    functionsAppliedRef.current.splice(0).forEach((resolve) => resolve());
  }, [formulaFunctions]);
  const whenFunctionsApplied = () =>
    new Promise((resolve) => functionsAppliedRef.current.push(resolve));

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
  // Another session's group rename, new group or deleted group (a delete
  // removes the first row with the ID, the heading)
  useSSEvents(apiRef, "catGroup", "catGroupID", {
    toRow: (data) => ({
      gridRowID: `group-${data.catGroupID}`,
      catGroupID: data.catGroupID,
      categoryName: data.catGroupName,
      header: true,
    }),
  });
  // Whatever changes the rows (a group chosen in a cell or the dialog, an
  // undo, another session's new or restored envelope) can leave an envelope
  // away from its group's heading: it is moved under it (budgetRowOrder.js).
  // setRowIndex publishes rowsSet itself, hence the guard.
  useEffect(() => {
    const api = apiRef.current;
    let moving = false;
    return api.subscribeEvent("rowsSet", () => {
      if (moving) return;
      moving = true;
      try {
        const count = api.getAllRowIds().length;
        for (let pass = 0; pass < count; pass += 1) {
          const rows = api.getAllRowIds().map((id) => api.getRow(id));
          const from = misplacedIndex(rows);
          if (from < 0) break;
          api.setRowIndex(getBudgetRowId(rows[from]), targetIndex(rows, from));
        }
      } finally {
        moving = false;
      }
    });
  }, [apiRef]);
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

  // The toolbar's Add Envelope: the first saved group shown in the grid
  function addCategoryToFirstGroup() {
    const heading = apiRef.current
      .getAllRowIds()
      .map((id) => apiRef.current.getRow(id))
      .find((row) => row.header && !row.newRow && row.catGroupID != null);
    if (!heading) {
      setSnackbar({ children: "Add a group first.", severity: "info" });
      return;
    }
    addCategory(heading.catGroupID);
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
  // grid first and the result is read back (the grid works it out as the row
  // goes in). It is saved as the budget, rounded to cents; a result that isn't
  // a number (a circular reference, dividing by zero, a reference to an
  // envelope that is gone) puts the old row back and refuses the save, as an
  // invalid amount is.
  function withFormulaResult(row, originalRow) {
    const problem = formulaProblem(row.categoryBudgetFormula);
    if (unsupportedFormulaPart(row.categoryBudgetFormula)) countLimit(LIMITS.formulaRange);
    if (problem) throw new Error(problem);
    apiRef.current.updateRows([row]);
    try {
      const result = gridCellFormulaResultSelector(apiRef, {
        id: getBudgetRowId(row),
        field: BUDGET_FIELD,
      });
      const withResult = {
        ...row,
        categoryBudget: budgetFromFormulaResult(result),
      };
      // A new object, so the Monthly column and what reads it follow
      apiRef.current.updateRows([withResult]);
      return withResult;
    } catch (error) {
      apiRef.current.updateRows([originalRow]);
      throw error;
    }
  }

  // The envelopes that depend on a changed budget have a new result, which is
  // saved as their budget too (one request each, in parallel) and told to the
  // user when it fails; they go back to their stored budget in the grid.
  async function saveChangedBudgets(changes) {
    const { saved, failed } = await saveBudgets(
      apiRef,
      changes,
      apiCallUpdateCategory,
    );
    if (failed.length > 0)
      setSnackbar({
        children: `Couldn't save ${failed.length} ${failed.length === 1 ? "budget" : "budgets"} from their formulas.`,
        severity: "error",
      });
    return saved;
  }

  // Saves an edited envelope and the formulas that depend on it, as one undo
  // step. Nothing is saved when the edit's own formula doesn't work out or
  // the formulas never settle ("Circular reference").
  async function saveEnvelope(updatedRow, originalRow) {
    let row = updatedRow;
    // Any formula text, also one that can't be saved (`'=5`, a lone `=`)
    if (row.categoryBudgetFormula != null)
      row = withFormulaResult(row, originalRow);
    else apiRef.current.updateRows([row]);
    let changes;
    try {
      changes = settleBudgets(apiRef, BUDGET_ROWS);
    } catch (error) {
      apiRef.current.updateRows([originalRow]);
      throw error;
    }
    let savedRow;
    try {
      savedRow = await updateCategory(row);
    } catch (error) {
      apiRef.current.updateRows([
        originalRow,
        ...changes.map((change) => change.before),
      ]);
      throw error;
    }
    const saved = await saveChangedBudgets(changes);
    if (saved.length === 0) history.recordSave(savedRow, originalRow);
    else
      history.recordSaveMany([
        [savedRow, originalRow],
        ...saved.map((change) => [change.after, change.before]),
      ]);
    return savedRow;
  }

  // The stored budgets that differ from what the formulas work out to (the
  // Dashboard changed a budget, an envelope was deleted, ...) are saved
  // quietly, with no undo step, and the user is told.
  async function saveDrift() {
    let changes;
    try {
      changes = settleBudgets(apiRef, BUDGET_ROWS);
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
      return;
    }
    if (changes.length === 0) return;
    const saved = await saveChangedBudgets(changes);
    if (saved.length > 0)
      setSnackbar({
        children:
          saved.length === 1
            ? "Updated 1 budget from its formula"
            : `Updated ${saved.length} budgets from their formulas`,
        severity: "info",
      });
  }
  // Once when the page opens
  const checkDriftOnLoad = useEffectEvent(() => saveDrift());
  useEffect(() => {
    checkDriftOnLoad();
  }, []);

  // The sidebar's pay (Available to Budget): saved, then the formulas that use
  // INCOME() or PAYCHECK() are worked out again and saved, all one undo step.
  // `change` is one of the pay's fields, e.g. `{ timeOpID }`.
  async function savePay(change) {
    try {
      const from = {
        categoryBudget: paychequeBudget,
        timeOpID: paycheque?.timeOpID,
        payDate: paycheque?.payDate,
        payBonus: Boolean(paycheque?.payBonus),
      };
      const to = { ...from, ...change };
      if (change.categoryBudget !== undefined) {
        const text = String(change.categoryBudget).trim();
        to.categoryBudget = text === "" ? NaN : Number(text);
        if (Number.isNaN(to.categoryBudget))
          throw new Error("Enter the pay as a number.");
      }
      const [field] = Object.keys(change);
      if (to[field] === from[field]) return;
      await apiCallUpdateCategory({
        categoryID: PAY_CATEGORY_ID,
        [field]: to[field],
      });

      // The functions change with the pay, once the loader has the new one
      const functionsChange =
        to.categoryBudget !== from.categoryBudget ||
        incomeOf(to) !== monthlyIncome;
      const applied = functionsChange ? whenFunctionsApplied() : undefined;
      await revalidator.revalidate();
      await applied;

      let changes;
      try {
        changes = settleBudgets(apiRef, BUDGET_ROWS);
      } catch (error) {
        await apiCallUpdateCategory({
          categoryID: PAY_CATEGORY_ID,
          [field]: from[field],
        });
        revalidator.revalidate();
        throw error;
      }
      const saved = await saveChangedBudgets(changes);
      push({
        resource: "category",
        kind: "payChange",
        data: {
          pay: { from: { [field]: from[field] }, to: { [field]: to[field] } },
          entries: saved.map((one) => ({
            id: getBudgetRowId(one.after),
            row: { ...one.after },
            changes: changesOf("category", one.after, one.before),
          })),
        },
      });
    } catch (error) {
      console.warn(error);
      setSnackbar({ children: error.message, severity: "error" });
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
            body: {
              id: row.categoryID,
              moveBalance: row.moveBalance,
              today: DateTime.now().toISODate(),
            },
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
      // Formulas that referred to it are errors now and keep their budget; any
      // other result that changed is saved
      saveDrift();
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

  // The dialog's values carry the budget as `budgetFromField` gives it (a
  // typed number clears the formula; a typed formula is worked out by the
  // grid, as an edit in a cell is). A new envelope goes into the grid first,
  // unsaved, like a row added in the grid, and is taken out again if it
  // can't be saved.
  async function saveEnvelopeFromDialog(values) {
    let before = envelopeDialogRow;
    if (!before) {
      const tempID = --nextRowIDRef.current;
      const { categoryName, catGroupID, timeOpID, categoryHidden } = values;
      before = {
        categoryName,
        catGroupID,
        timeOpID,
        categoryHidden,
        categoryBudget: 0,
        categoryBudgetFormula: null,
        categoryID: tempID,
        gridRowID: tempID,
        newRow: true,
      };
      await addRowToGroup(before);
    }
    try {
      const saved = await saveEnvelope({ ...before, ...values }, before);
      apiRef.current.updateRows([saved]);
    } catch (error) {
      if (before.newRow)
        apiRef.current.updateRows([
          { gridRowID: getBudgetRowId(before), _action: "delete" },
        ]);
      throw error;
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
      // A new envelope's or group's name is selected, so typing replaces it
      renderEditCell: (params) => <NameEditCell {...params} />,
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
      valueParser: budgetParser,
      // No edit cell of our own, not even the text column's input: the formula
      // feature then edits every budget in MUI's formula editor (it uses the
      // column's own editor for a plain value when there is one, and a custom
      // one, like the calculator in `CurrencyEditCell`, for formulas too). So
      // a first `=` typed over a number gets the editor's colours and
      // autocomplete at once (`undefined` would keep the text input: the grid
      // skips undefined column props and the column type's editor stays).
      renderEditCell: null,
      allowFormulas: true,
      valueGetter: budgetGetter,
      valueSetter: budgetSetter,
      valueFormatter: formatBudget,
      // The formula bar commits through the paste path, so this is what a
      // number typed there goes through (the currency column's parser
      // refuses 0, a budget of nothing)
      pastedValueParser: budgetPastedValueParser,
      width: 120,
      sortable: false,
      // A formula's text never gets here (the formula feature lets it through)
      preProcessEditCellProps: (params) => ({
        ...params.props,
        error: !Number.isFinite(params.props.value),
      }),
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
      renderCell: (params) => <MoneyCell {...params} />,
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
      {/* A narrower page has the pay above the table, in a box as wide as
          it, outside the table's Grid so its To Allocate strip can stick
          while the whole page scrolls; a wider one has it docked on the right
          (the Drawer below), and the table leaves it room. Both go by the
          page's width, not the window's */}
      {!isLarger && (
        <BudgetSettingsSidebar
          tableData={sidebarRows}
          savePay={savePay}
          inline
        />
      )}
      <Grid container spacing={2}>
        <Grid
          size={isLarger ? 9 : 12}
          onMouseDownCapture={(event) =>
            insertCellReference(event, apiRef, {
              budgetField: BUDGET_FIELD,
              monthlyField: "monthlyBudget",
            })
          }
        >
          <StripedDataGrid
            layoutId="budgetConfig"
            getRowTint={headingTint}
            width={SETTINGS_TABLE_WIDTH}
            apiRef={apiRef}
            rows={tableData}
            columns={columns}
            getRowId={getBudgetRowId}
            featureDependencies={FEATURE_DEPENDENCIES}
            formulaFunctions={formulaFunctions}
            formulaA1Notation
            // On wider screens the grid is the window's height and its rows
            // scroll inside it, so the toolbar's formula bar (and the column
            // letters) stay in view; the grid's root clips, so a sticky toolbar
            // can't work. A list of cards on a phone grows with the page.
            autoHeight={isListView}
            editMode="row"
            //checkboxSelection
            disableRowSelectionOnClick
            showToolbar
            slots={{ toolbar: TableToolbar }}
            slotProps={{
              // The getting-started envelopes tour points at the table
              root: { "data-tour": "budget-table" },
              toolbar: isListView
                ? {
                    addCategoryToFirstGroup: () => setEnvelopeDialogRow(null),
                    addHeader: () => setGroupDialogRow(null),
                    isListView,
                  }
                : { addCategoryToFirstGroup, addHeader },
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
                const savedRow = await saveEnvelope(updatedRow, originalRow);
                revalidator.revalidate();
                return savedRow;
              } else return originalRow;
            }}
            {...listViewProps}
          />
        </Grid>
      </Grid>

      {/* Docked, it starts below the top bar (Theme/MainTheme.js) */}
      <Drawer variant={"permanent"} anchor="right" hidden={!isLarger}>
        <Box sx={{ p: 2, pb: CORNER_BUTTON_ROOM }}>
          <BudgetSettingsSidebar tableData={sidebarRows} savePay={savePay} />
        </Box>
      </Drawer>

      {envelopeDialogRow !== undefined && (
        <BudgetEnvelopeDialog
          apiRef={apiRef}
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
