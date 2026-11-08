import {
  GridActionsCell,
  GridActionsCellItem,
  GridRowModes,
  Toolbar as DataGridToolbar,
  useGridApiRef,
} from "#mui-x/dataGrid";
import Grid from "@mui/material/Grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, CreateNewFolder, Delete } from "@mui/icons-material";
import { useRef, useState } from "react";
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

export function BudgetSettings() {
  const apiRef = useGridApiRef();
  const theme = useTheme();
  const isLarger = useMediaQuery(theme.breakpoints.up("lg"));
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

  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();
  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(categories);
  const nextCategoryIDRef = useRef(categories.length);

  // Resync the grid rows when the loader data changes (adjusting state during render)
  const [prevLoaderRows, setPrevLoaderRows] = useState(categories);
  if (prevLoaderRows !== categories) {
    setPrevLoaderRows(categories);
    setTableData(categories);
  }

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
      [newCategory.id]: {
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
      [newCatGroup.id]: {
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

  async function updateCategory(updatedRow) {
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
      width: 45,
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
              tableData={tableData}
              apiCallUpdateCategory={apiCallUpdateCategory}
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
                else return updateCategory(updatedRow);
              } else return originalRow;
            }}
          />
        </Grid>
      </Grid>

      <Drawer variant={"permanent"} anchor="right" hidden={!isLarger}>
        <MaterialToolbar />
        <BudgetSettingsSidebar
          tableData={tableData}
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
