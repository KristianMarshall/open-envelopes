import { Delete, FileCopy, Security } from "@mui/icons-material";
import { Button } from "@mui/material";
import Box from "@mui/material/Box";
import {
  DataGrid,
  GridToolbar,
  GridActionsCellItem,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

export async function loader() {
  const dashboard = await fetchWrapper("dashboard");
  return { dashboard };
}

const columns = [
  { field: "id", headerName: "ID", width: 90 },
  {
    field: "firstName",
    headerName: "First name",
    width: 150,
    editable: true,
  },
  {
    field: "lastName",
    headerName: "Last name",
    width: 150,
    editable: true,
  },
  {
    field: "age",
    headerName: "Age",
    type: "number",
    width: 110,
    editable: true,
    valueFormatter: (params) => {
      if (!params.value) {
        return params.value;
      }
      // Convert the decimal value to a percentage
      return currencyFormatter.format(params.value);
    },
  },
  {
    field: "country",
    headerName: "Country",
    type: "singleSelect",
    width: 110,
    editable: true,
    valueOptions: ["United Kingdom", "Spain", "Brazil"],
  },
  {
    field: "fullName",
    headerName: "Full name",
    description: "This column has a value getter and is not sortable.",
    sortable: false,
    width: 160,
    valueGetter: (params) =>
      `${params.row.firstName || ""} ${params.row.lastName || ""}`,
  },
  {
    field: "Actions",
    type: "actions",
    width: 80,
    getActions: (params) => [
      <GridActionsCellItem
        icon={<Delete />}
        label="Delete"
        //onClick={deleteUser(params.id)}
      />,
      <GridActionsCellItem
        icon={<Security />}
        label="Toggle Admin"
        //onClick={toggleAdmin(params.id)}
        showInMenu
      />,
      <GridActionsCellItem
        icon={<FileCopy />}
        label="Duplicate User"
        //onClick={duplicateUser(params.id)}
        showInMenu
      />,
    ],
  },
];

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const { dashboard } = useLoaderData();

  const columns = [
    {
      field: "Envelope",
      headerName: "Envelope",
      type: "string",
      width: 150,
      editable: false,
    },
    {
      field: "Activity",
      headerName: "Activity",
      type: "number",
      width: 100,
      editable: false,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return currencyFormatter.format(params.value);
      },
    },
    {
      field: "Balance",
      headerName: "Balance",
      type: "number",
      width: 100,
      editable: false,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return currencyFormatter.format(params.value);
      },
    },
    {
      field: "Total Budgeted",
      headerName: "Total Budgeted",
      type: "number",
      width: 100,
      editable: false,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return currencyFormatter.format(params.value);
      },
    },
    {
      field: "catGroupID",
      headerName: "Category Group",
      type: "number",
      width: 150,
      editable: false,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return dashboard[2][params.value - 1].catGroupName;
      },
    },
  ];

  return (
    <Box sx={{ height: "80vh", maxWidth: "90vw" }}>
      <DataGrid
        apiRef={apiRef}
        getRowId={(row) => row.categoryID}
        rows={dashboard[1]}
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
      />

      {/* <Button
        onClick={() => {
          let newRow = { id: Math.random(), firstName: "test" };
          apiRef.current.updateRows([newRow]);
        }}
      >
        add row
      </Button> */}
    </Box>
  );
}
