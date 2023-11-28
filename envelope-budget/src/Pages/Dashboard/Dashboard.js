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
import { Add, Delete } from "@mui/icons-material";
import { useEffect, useRef, useState } from "react";
import MonthSelector from "../../Components/Common/MonthSelector";

export async function loader({ request }) {
  const monthDelta = new URL(request.url).searchParams.get("monthDelta");

  const [dates, dashboard, categoryGroups] = await fetchWrapper({
    url: "dashboard",
    searchParams: { monthDelta },
  });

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
    if (i === 0) return;
    dashboard.splice(catGroup.index + i - 1, 0, {
      Envelope: categoryGroups[catGroup.catGroupID - 1].catGroupName,
      catGroupID: catGroup.catGroupID,
      header: true,
    });
  });

  //create id for each row for easier reference
  dashboard.forEach((row, index) => (row.id = index));

  return { dates, dashboard, categoryGroups, monthDelta };
}

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const { /* dates, */ dashboard = [], categoryGroups = [] } = useLoaderData();

  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(dashboard);
  const nextCategoryID = useRef(dashboard.length);

  useEffect(() => {
    setTableData(dashboard);
  }, [dashboard]);

  function addCategory(catGroupID) {
    const newCategory = {
      id: nextCategoryID.current++,
      catGroupID,
      categoryBudget: 0,
      Envelope: "New Envelope",
      newRow: true,
    };

    const newRowIndex = tableData.findIndex(
      (row) => row.catGroupID === catGroupID && !row.header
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
        updatedRow
      )
    );
    return updatedRow;
  }

  async function saveHeader(updatedRow) {
    const response = await fetchWrapper({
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
          1
        )
      );
    } catch (error) {
      console.log(error);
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
        if (params.id <= 1) return [];
        if (params.row.header)
          return [
            <GridActionsCellItem
              icon={<Add />}
              label="Envelope"
              onClick={() => addCategory(params.row.catGroupID)}
              showInMenu
            />,
          ];
        else
          return [
            <GridActionsCellItem
              icon={<Delete />}
              label="Delete"
              onClick={() => {
                deleteCategory(params.row);
              }}
              showInMenu
            />,
          ];
      },
    },
  ];

  return (
    <>
      <MonthSelector />
      <StripedDataGrid
        apiRef={apiRef}
        rows={tableData}
        columns={columns}
        slots={{ toolbar: GridToolbar }}
        slotProps={{
          toolbar: {
            showQuickFilter: true,
          },
        }}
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
    </>
  );
}
