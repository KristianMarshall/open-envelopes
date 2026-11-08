import {
  GRID_FORMULA_FUNCTIONS,
  GridActionsCell,
  GridActionsCellItem,
  GridRowModes,
  Toolbar as DataGridToolbar,
  formulaFeature,
  gridFormulaLookupSelector,
  useGridApiRef,
} from "#mui-x/dataGrid";
import Grid from "@mui/material/Grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, CreateNewFolder, Delete } from "@mui/icons-material";
import { useMemo, useRef, useState } from "react";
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
  useMediaQuery,
  useTheme,
} from "@mui/material";
import BudgetSettingsSidebar from "./BudgetSettingsSidebar";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { CurrencyEditCell } from "../../Components/CustomEditCells";
import UndoRedoButtons from "../../Components/UndoRedoButtons";
import { useGridRowHistory } from "#mui-x/gridHistory";

// ---- PROTOTYPE (formulas) ----
// There is no categoryBudgetFormula column yet, so the formulas live in
// localStorage keyed by categoryID. The grid's categoryBudget field holds the
// formula source when there is one, else the number; budgetValue is the stored
// number.
const flag = (name) => {
  try {
    return localStorage.getItem(name) === "1";
  } catch {
    return false;
  }
};
const loadFormulas = () => {
  try {
    return JSON.parse(localStorage.getItem("probeFormulas") || "{}");
  } catch {
    return {};
  }
};
const saveFormulas = (map) =>
  localStorage.setItem("probeFormulas", JSON.stringify(map));
const probe = (...args) => {
  (globalThis.__probe ??= []).push(args);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withFormulas = (rows) => {
  const formulas = loadFormulas();
  return rows.map((row) =>
    row.header
      ? row
      : {
          ...row,
          budgetValue: row.categoryBudget,
          categoryBudget: formulas[row.categoryID] ?? row.categoryBudget,
        },
  );
};
const gridId = (row) =>
  row.header
    ? `g${row.catGroupID}`
    : (row.categoryID ?? `new${row.id}`);
const isFormula = (v) => typeof v === "string" && v.startsWith("=");
// ---- /PROTOTYPE ----

function TableToolbar({ addCategory, addHeader }) {
  return (
    <DataGridToolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <UndoRedoButtons />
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

export function BudgetSettings() {
  const apiRef = useGridApiRef();
  const theme = useTheme();
  const isLarger = useMediaQuery(theme.breakpoints.up("lg"));
  const {
    categories = NO_ROWS,
    categoryGroups = [],
    timeOptions = [],
    paycheque,
  } = useLoaderData();
  // PROTOTYPE: the sidebar's Avg Paycheque and Frequency (category 1)
  const [paychequeState, setPaychequeState] = useState({
    budget: Number(paycheque?.categoryBudget) || 0,
    timeOpID: paycheque?.timeOpID,
  });
  const lengthByTimeOp = new Map(
    timeOptions.map((option) => [option.timeOpID, option.timeOpLength]),
  );
  // An envelope with no frequency is budgeted monthly
  const monthlyTimeOpID = timeOptions.find(
    (option) => option.timeOpLength === 12,
  )?.timeOpID;

  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();
  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(() => withFormulas(categories));
  const nextCategoryIDRef = useRef(categories.length);

  // Resync the grid rows when the loader data changes (adjusting state during render)
  const [prevLoaderRows, setPrevLoaderRows] = useState(categories);
  if (prevLoaderRows !== categories) {
    setPrevLoaderRows(categories);
    setTableData(withFormulas(categories));
  }

  // PROTOTYPE: undo of single-row edits only (dependents are not part of the step)
  const history = useGridRowHistory(apiRef, {
    getRowId: (row) => row.categoryID,
    isNewRow: (row) => Boolean(row.newRow),
    ignoreFields: ["newRow", "budgetValue", "id"],
    save: async (row) => {
      const value = isFormula(row.categoryBudget)
        ? gridFormulaLookupSelector(apiRef)[gridId(row)]?.categoryBudget?.value
        : row.categoryBudget;
      probe("history save", row.categoryBudget, value);
      await fetchWrapper({
        method: "PATCH",
        url: "category",
        body: { categoryID: row.categoryID, categoryBudget: value },
      });
    },
    restore: async () => {},
    remove: async () => {},
    onError: (error) => probe("history error", String(error)),
  });

  // PROTOTYPE: custom functions read the stored values through a ref; the
  // registry is rebuilt when their inputs change (flag probeStale turns that off)
  const dataRef = useRef(tableData);
  dataRef.current = tableData;
  const paychequeRef = useRef(paychequeState);
  paychequeRef.current = paychequeState;
  const lengthRef = useRef(lengthByTimeOp);
  lengthRef.current = lengthByTimeOp;
  const signature = flag("probeStale")
    ? ""
    : tableData
        .map((r) => `${r.categoryID}:${r.budgetValue}:${r.timeOpID}:${r.catGroupID}:${r.categoryName}`)
        .join("|") + `|P${paychequeState.budget}:${paychequeState.timeOpID}`;
  const formulaFunctions = useMemo(
    () => ({
      ...GRID_FORMULA_FUNCTIONS,
      PAYCHECK: {
        name: "PAYCHECK",
        minArgs: 0,
        maxArgs: 0,
        signature: "PAYCHECK()",
        description: "The paycheck amount (stub)",
        apply: () => paychequeRef.current.budget,
      },
      INCOME: {
        name: "INCOME",
        minArgs: 0,
        maxArgs: 0,
        signature: "INCOME()",
        description: "Monthly income: Avg Paycheque x frequency / 12",
        apply: () =>
          monthlyBudget(
            paychequeRef.current.budget,
            lengthRef.current.get(paychequeRef.current.timeOpID) ?? 12,
          ),
      },
      GROUP: {
        name: "GROUP",
        minArgs: 1,
        maxArgs: 2,
        signature: 'GROUP("name"[, "budget"])',
        description: "Total of a group's monthly budgets",
        apply: ([name, mode]) => {
          const rows = dataRef.current;
          const header = rows.find((r) => r.header && r.categoryName === name);
          if (!header)
            return {
              kind: "error",
              code: "#REF!",
              message: `No group named ${name}`,
            };
          return rows
            .filter((r) => !r.header && r.catGroupID === header.catGroupID)
            .reduce(
              (sum, r) =>
                sum +
                (mode === "budget"
                  ? Number(r.budgetValue) || 0
                  : monthlyBudget(
                      r.budgetValue,
                      lengthRef.current.get(r.timeOpID) ?? 12,
                    )),
              0,
            );
        },
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- prototype: signature stands for the data
    [signature],
  );

  function addCategory(catGroupID) {
    const newCategory = {
      id: nextCategoryIDRef.current++,
      catGroupID,
      categoryBudget: 0,
      timeOpID: monthlyTimeOpID,
      categoryName: "New Envelope",
      newRow: true,
    };

    const newRowIndex = tableData.findIndex(
      (row) => row.catGroupID === catGroupID && !row.header,
    );

    setTableData(tableData.toSpliced(newRowIndex, 0, newCategory));

    setRowModesModel((oldModel) => ({
      ...oldModel,
      [gridId(newCategory)]: {
        mode: GridRowModes.Edit,
        fieldToFocus: "categoryName",
      },
    }));
  }
  function addHeader() {
    const newCatGroup = {
      id: nextCategoryIDRef.current++,
      categoryName: "New Group",
      newRow: true,
      header: true,
    };

    setTableData([...tableData, newCatGroup]);

    setRowModesModel((oldModel) => ({
      ...oldModel,
      [`new${newCatGroup.id}`]: {
        mode: GridRowModes.Edit,
        fieldToFocus: "categoryName",
      },
    }));
  }

  async function apiCallUpdateCategory(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category",
      body: {
        categoryID: updatedRow.categoryID,
        categoryName: updatedRow.categoryName,
        categoryBudget: updatedRow.categoryBudget,
        categoryHidden: updatedRow.categoryHidden,
        catGroupID: updatedRow.catGroupID,
        timeOpID: updatedRow.timeOpID,
      },
    });
    return response;
  }

  // PROTOTYPE: save a budget edit and every envelope whose result changed.
  // The edited row is put into the grid first (updateRows runs the formula pass
  // synchronously), the lookup is read, and the changed rows are PATCHed.
  // PROTOTYPE: the sidebar saves category 1, then every formula that uses
  // PAYCHECK() / INCOME() is recalculated and saved like a budget edit
  async function sidebarSave(row) {
    const response = await apiCallUpdateCategory(row);
    setPaychequeState((old) => ({
      budget: row.categoryBudget !== undefined ? Number(row.categoryBudget) || 0 : old.budget,
      timeOpID: row.timeOpID ?? old.timeOpID,
    }));
    await sleep(60);
    const api = apiRef.current;
    const changed = new Map();
    for (let iteration = 0; iteration < 10; iteration++) {
      const lookup = gridFormulaLookupSelector(apiRef);
      const updates = [];
      for (const [rowId, cols] of Object.entries(lookup)) {
        const res = cols.categoryBudget;
        const r = api.getRow(rowId) ?? api.getRow(Number(rowId));
        if (!res || !r) continue;
        if (res.type === "error") throw new Error(`Formula error ${res.code}`);
        if (res.value !== r.budgetValue) {
          updates.push({ ...r, budgetValue: res.value });
          changed.set(r.categoryID, res.value);
        }
      }
      probe("sidebar iteration", iteration, updates.map((u) => [u.categoryName, u.budgetValue]));
      if (!updates.length) break;
      api.updateRows(updates);
      await sleep(60);
    }
    const body = [...changed].map(([categoryID, categoryBudget]) => ({ categoryID, categoryBudget }));
    probe("sidebar bulk", body);
    await Promise.all(body.map((b) => fetchWrapper({ method: "PATCH", url: "category", body: b })));
    return response;
  }

  async function saveWithDependents(updatedRow, originalRow) {
    const api = apiRef.current;
    const id = gridId(updatedRow);
    const before = new Map(
      dataRef.current.map((r) => [gridId(r), r]),
    );
    const restore = () => {
      api.updateRows([...before.values()].filter((r) => api.getRow(gridId(r))));
    };
    const evaluated = () => {
      const lookup = gridFormulaLookupSelector(apiRef);
      return (rowId) => lookup[rowId]?.categoryBudget;
    };
    // 1. put the edit in the grid, let the engine evaluate
    api.updateRows([updatedRow]);
    await sleep(0);
    let result = evaluated()(id);
    probe("edited result", id, updatedRow.categoryBudget, result);
    if (isFormula(updatedRow.categoryBudget) && !result) {
      restore();
      throw new Error("Formula was not evaluated");
    }
    if (result?.type === "error") {
      restore();
      throw new Error(`Formula error ${result.code}`);
    }
    // 2. fixpoint: stored values follow the formulas until nothing changes
    const changed = new Map();
    const value = (rowId, row) => {
      const res = evaluated()(rowId);
      return res ? (res.type === "value" ? res.value : null) : null;
    };
    if (!isFormula(updatedRow.categoryBudget)) {
      api.updateRows([
        { ...updatedRow, budgetValue: Number(updatedRow.categoryBudget) },
      ]);
      await sleep(30);
    }
    changed.set(id, value(id));
    for (let iteration = 0; iteration < 10; iteration++) {
      const lookup = gridFormulaLookupSelector(apiRef);
      const updates = [];
      for (const [rowId, cols] of Object.entries(lookup)) {
        const res = cols.categoryBudget;
        if (!res) continue;
        const row = api.getRow(rowId) ?? api.getRow(Number(rowId));
        if (!row) continue;
        if (res.type === "error") {
          probe("error in", rowId, res.code);
          restore();
          throw new Error(`Formula error ${res.code} in ${row.categoryName}`);
        }
        if (res.value !== row.budgetValue) {
          updates.push({ ...row, budgetValue: res.value });
          changed.set(gridId(row), res.value);
        }
      }
      probe("iteration", iteration, updates.map((u) => [u.categoryName, u.budgetValue]));
      if (updates.length === 0) break;
      if (iteration === 9) {
        restore();
        throw new Error("Circular reference");
      }
      api.updateRows(updates);
      await sleep(30);
    }
    // 3. save
    const formulas = loadFormulas();
    const requests = [];
    for (const [rowId] of changed) {
      const row = api.getRow(rowId);
      const budget = row.budgetValue;
      const rowIsEdited = rowId === id;
      const cell = rowIsEdited ? updatedRow.categoryBudget : row.categoryBudget;
      if (isFormula(cell)) formulas[row.categoryID] = cell;
      else delete formulas[row.categoryID];
      requests.push({
        categoryID: row.categoryID,
        categoryBudget: isFormula(cell) ? budget : cell,
        categoryBudgetFormula: isFormula(cell) ? cell : null,
      });
    }
    probe("bulk body", requests);
    saveFormulas(formulas);
    await Promise.all(
      requests.map((r) =>
        fetchWrapper({
          method: "PATCH",
          url: "category",
          body: { categoryID: r.categoryID, categoryBudget: r.categoryBudget },
        }),
      ),
    );
    const finalRow = api.getRow(id);
    return { ...updatedRow, budgetValue: finalRow?.budgetValue };
  }

  async function updateCategory(updatedRow, originalRow) {
    if (!updatedRow.newRow && updatedRow.categoryBudget !== originalRow.categoryBudget) {
      const saved = await saveWithDependents(updatedRow, originalRow);
      // other fields (name, frequency, group, hidden) still go through the old path
      await apiCallUpdateCategory({
        ...updatedRow,
        categoryBudget: saved.budgetValue,
      });
      setTableData((rows) =>
        rows.map((r) => (r.id === updatedRow.id ? saved : r)),
      );
      history.recordSave(saved, originalRow);
      return saved;
    }
    const response = await apiCallUpdateCategory(updatedRow);

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      updatedRow.categoryID = response.insertId;
    }

    //TODO if catGroupID changed find new location to insert in the array
    setTableData(
      tableData.toSpliced(
        tableData.findIndex((row) => row.id === updatedRow.id),
        1,
        updatedRow,
      ),
    );
    return updatedRow;
  }

  async function updateHeader(updatedRow) {
    await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category/group",
      body: {
        catGroupName: updatedRow.categoryName,
        catGroupID: updatedRow.catGroupID,
      },
    });
    return updatedRow;
  }

  async function deleteCategory(row) {
    try {
      if (!row.newRow)
        await fetchWrapper({
          method: "DELETE",
          url: "category",
          body: { id: row.categoryID, moveBalance: row.moveBalance },
        });
      setTableData(
        tableData.toSpliced(
          tableData.findIndex((r) => r.id === row.id),
          1,
        ),
      );
    } catch (error) {
      if (error.errorCode === 10) {
        setSelectedRow(row);
        setOpenDeleteDialog(true);
      } else {
        console.warn(error);
      }
    }
  }

  const handleClose = () => {
    setSelectedRow(null);
    setOpenDeleteDialog(false);
  };

  const handlersRef = useRef({});
  handlersRef.current = { addCategory, deleteCategory };
  const columns = useMemo(() => [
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
      ...(flag("probeOwn")
        ? Object.fromEntries(
            Object.entries(currencyColumn).filter(
              ([key]) => key !== "renderEditCell",
            ),
          )
        : {
            ...currencyColumn,
            renderEditCell: (params) => (
              <CurrencyEditCell {...params} formulaMode />
            ),
          }),
      allowFormulas: true,
      ...(flag("probeOwn") ? { type: "string", align: "right", headerAlign: "right" } : {}),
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
      valueGetter: (_value, row, _colDef, apiRef) => {
        if (row.header) return undefined;
        // The evaluated budget (the formula's result for a formula row)
        const budget = apiRef.current.getRowValue(
          row,
          apiRef.current.getColumn("categoryBudget"),
        );
        return monthlyBudget(
          budget,
          lengthByTimeOp.get(row.timeOpID ?? monthlyTimeOpID),
        );
      },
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
      width: 45,
      renderCell: (params) => (
        <GridActionsCell {...params}>
          {params.row.header ? (
            <GridActionsCellItem
              icon={<Add />}
              label="Envelope"
              onClick={() => handlersRef.current.addCategory(params.row.catGroupID)}
            />
          ) : (
            <GridActionsCellItem
              icon={<Delete />}
              label="Delete"
              onClick={() => {
                handlersRef.current.deleteCategory(params.row);
              }}
            />
          )}
        </GridActionsCell>
      ),
    },
  ], [timeOptions, categoryGroups]); // eslint-disable-line react-hooks/exhaustive-deps -- prototype

  return (
    <>
      <Grid container spacing={2} direction={"row-reverse"}>
        <Grid size={{ xs: 12, lg: 3 }}>
          {!isLarger && (
            <BudgetSettingsSidebar
              tableData={tableData}
              apiCallUpdateCategory={sidebarSave}
            />
          )}
        </Grid>

        <Grid size={{ xs: 12, lg: 9 }}>
          <StripedDataGrid
            apiRef={apiRef}
            rows={tableData}
            columns={columns}
            //autoPageSize
            autoHeight
            editMode="row"
            getRowId={gridId}
            historyEventHandlers={history.historyEventHandlers}
            featureDependencies={{ formula: formulaFeature }}
            formulaFunctions={formulaFunctions}
            formulaA1Notation={flag("probeA1")}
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
            rowModesModel={rowModesModel}
            isCellEditable={(params) =>
              !params.row.header || params.field === "categoryName"
            }
            onRowModesModelChange={(newModel) => setRowModesModel(newModel)}
            processRowUpdate={(updatedRow, originalRow) => {
              if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
                if (updatedRow.header) return updateHeader(updatedRow);
                else return updateCategory(updatedRow, originalRow);
              } else return originalRow;
            }}
          />
        </Grid>
      </Grid>

      <Drawer variant={"permanent"} anchor="right" hidden={!isLarger}>
        <MaterialToolbar />
        <BudgetSettingsSidebar
          tableData={tableData}
          apiCallUpdateCategory={sidebarSave}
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
