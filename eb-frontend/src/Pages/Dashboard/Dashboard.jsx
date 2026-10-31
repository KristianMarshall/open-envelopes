import {
  GridActionsCell,
  GridActionsCellItem,
  GridRowModes,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete } from "@mui/icons-material";
import { useRef, useState } from "react";
import MonthSelector from "../../Components/MonthSelector";
import { dataGridCurrency } from "../../utils/common";
import Grid from "@mui/material/Grid";

// Stable fallback: a fresh [] each render would defeat the identity check below
const NO_ROWS = [];

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const { /* dates, */ dashboard = NO_ROWS, categoryGroups = [] } = useLoaderData();

  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(dashboard);
  const nextCategoryIDRef = useRef(dashboard.length);

  // Resync the grid rows when the loader data changes (adjusting state during render)
  const [prevLoaderRows, setPrevLoaderRows] = useState(dashboard);
  if (prevLoaderRows !== dashboard) {
    setPrevLoaderRows(dashboard);
    setTableData(dashboard);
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
        density="compact"
        editMode="row"
        //checkboxSelection
        disableRowSelectionOnClick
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
    </Grid>
  );
}
