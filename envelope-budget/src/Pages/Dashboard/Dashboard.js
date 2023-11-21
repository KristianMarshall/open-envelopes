import {
  GridActionsCellItem,
  GridRowModes,
  GridToolbar,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import StripedDataGrid, {
  dataGridCurrency,
} from "../../Components/Common/StripedDataGrid";
import { Add } from "@mui/icons-material";
import { useRef, useState } from "react";

export async function loader() {
  const [dates, dashboard, categoryGroups] = await fetchWrapper("dashboard");
  //Splices in category group headers into the data
  let spliceLocation = [];
  let lastCatGroupId = -1;
  dashboard.forEach((row, index) => {
    if (row.catGroupID !== lastCatGroupId) {
      lastCatGroupId = row.catGroupID;
      spliceLocation.push({ index, catGroupID: row.catGroupID });
    }
  });
  spliceLocation.forEach((catGroup, i) => {
    dashboard.splice(catGroup.index + i, 0, {
      categoryID: i * -1,
      Envelope: categoryGroups[catGroup.catGroupID - 1].catGroupName,
      catGroupID: catGroup.catGroupID,
      header: true,
    });
  });

  return { dates, dashboard, categoryGroups };
}

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const { /* dates, */ dashboard = [], categoryGroups = [] } = useLoaderData();

  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(dashboard);
  const nextCategoryID = useRef(categoryGroups.length * -1);

  function addCategory(catGroupID) {
    const newCategory = {
      categoryID: nextCategoryID.current--,
      catGroupID,
      Balance: 0,
      Activity: 0,
      "Total Budgeted": 0,
      Envelope: "New Category",
      newRow: true,
    };

    const newRowIndex = tableData.findIndex(
      (row) => row.catGroupID === catGroupID && !row.header
    );

    setTableData(tableData.toSpliced(newRowIndex, 0, newCategory));
    setRowModesModel((oldModel) => ({
      ...oldModel,
      [newCategory.categoryID]: {
        mode: GridRowModes.Edit,
        fieldToFocus: "Envelope",
      },
    }));
  }

  async function saveCategory(updatedRow) {
    const originalId = updatedRow.categoryID;
    if (updatedRow.newRow) {
      const response = await fetchWrapper("POST", "category", {
        categoryName: updatedRow.Envelope,
        categoryBudget: updatedRow.categoryBudget,
        catGroupID: updatedRow.catGroupID,
      });
      updatedRow.newRow = false;
      updatedRow.categoryID = response.insertId;
    } else {
      const response = await fetchWrapper("PATCH", "category", {
        categoryName: updatedRow.Envelope,
        categoryBudget: updatedRow.categoryBudget,
        catGroupID: updatedRow.catGroupID,
      });
    }
    setTableData(
      tableData.toSpliced(
        tableData.findIndex((row) => row.categoryID === originalId),
        1,
        updatedRow
      )
    );
    return updatedRow;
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
      width: 0,
      editable: false,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return categoryGroups[params.value - 1].catGroupName;
      },
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (params) => {
        if (params.row.header && params.id !== -0)
          return [
            <GridActionsCellItem
              icon={<Add />}
              label="Category"
              onClick={() => addCategory(params.row.catGroupID)}
              showInMenu
            />,
          ];
        else return [];
      },
    },
  ];

  return (
    <StripedDataGrid
      apiRef={apiRef}
      getRowId={(row) => row.categoryID}
      rows={tableData}
      columns={columns}
      pageSizeOptions={[5]}
      slots={{ toolbar: GridToolbar }}
      slotProps={{
        toolbar: {
          showQuickFilter: true,
        },
      }}
      autoPageSize
      density="compact"
      editMode="row"
      //checkboxSelection
      disableRowSelectionOnClick
      rowModesModel={rowModesModel}
      onRowModesModelChange={(newModel) => setRowModesModel(newModel)}
      processRowUpdate={saveCategory}
      initialState={{
        columns: {
          columnVisibilityModel: {
            catGroupID: false,
          },
        },
      }}
    />
  );
}
