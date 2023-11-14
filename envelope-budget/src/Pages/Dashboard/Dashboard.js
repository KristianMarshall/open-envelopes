import Box from "@mui/material/Box";
import { GridToolbar, useGridApiRef } from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import StripedDataGrid, {
  dataGridCurrency,
  calcTableWidth,
} from "../../Components/Common/StripedDataGrid";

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
      header: true,
    });
  });

  return { dates, dashboard, categoryGroups };
}

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const { dates, dashboard, categoryGroups } = useLoaderData();

  const columns = [
    {
      field: "Envelope",
      headerName: "Envelope",
      type: "string",
      width: 170,
      editable: false,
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
  ];

  return (
    <StripedDataGrid
      apiRef={apiRef}
      getRowId={(row) => row.categoryID}
      rows={dashboard}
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
