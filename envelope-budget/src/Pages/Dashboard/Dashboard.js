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
  const dashboard = await fetchWrapper("transactionsJson?page=0&take=200");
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

let rows = [
  { id: 1, lastName: "Snow", firstName: "Jon", age: 35 },
  { id: 2, lastName: "Lannister", firstName: "Cersei", age: 42 },
  { id: 3, lastName: "Lannister", firstName: "Jaime", age: 45 },
  { id: 4, lastName: "Stark", firstName: "Arya", age: 16 },
  { id: 5, lastName: "Targaryen", firstName: "Daenerys", age: null },
  { id: 6, lastName: "Melisandre", firstName: null, age: 150 },
  { id: 7, lastName: "Clifford", firstName: "Ferrara", age: 44 },
  { id: 8, lastName: "Frances", firstName: "Rossini", age: 36 },
  { id: 9, lastName: "Roxie", firstName: "Harvey", age: 65 },
  { id: 11, lastName: "Snow", firstName: "Jon", age: 35 },
  { id: 12, lastName: "Lannister", firstName: "Cersei", age: 42 },
  { id: 13, lastName: "Lannister", firstName: "Jaime", age: 45 },
  { id: 14, lastName: "Stark", firstName: "Arya", age: 16 },
  { id: 15, lastName: "Targaryen", firstName: "Daenerys", age: null },
  { id: 16, lastName: "Melisandre", firstName: null, age: 150 },
  { id: 17, lastName: "Clifford", firstName: "Ferrara", age: 44 },
  { id: 18, lastName: "Frances", firstName: "Rossini", age: 36 },
  { id: 19, lastName: "Roxie", firstName: "Harvey", age: 65 },
  { id: 21, lastName: "Snow", firstName: "Jon", age: 35 },
  { id: 22, lastName: "Lannister", firstName: "Cersei", age: 42 },
  { id: 23, lastName: "Lannister", firstName: "Jaime", age: 45 },
  { id: 24, lastName: "Stark", firstName: "Arya", age: 16 },
  { id: 25, lastName: "Targaryen", firstName: "Daenerys", age: null },
  { id: 26, lastName: "Melisandre", firstName: null, age: 150 },
  { id: 27, lastName: "Clifford", firstName: "Ferrara", age: 44 },
  { id: 28, lastName: "Frances", firstName: "Rossini", age: 36 },
  { id: 29, lastName: "Roxie", firstName: "Harvey", age: 65 },
];

const newColumns = [
  {
    field: "Date",
    headerName: "Date",
    type: "date",
    width: 150,
    editable: true,
    valueGetter: (params) => {
      if (!params.value) return params.value;
      return new Date(params.value);
    },
  },
  {
    field: "Amount",
    headerName: "Amount",
    type: "number",
    width: 100,
    editable: true,
    valueFormatter: (params) => {
      if (!params.value) return params.value;
      return currencyFormatter.format(params.value);
    },
  },
  {
    field: "Category",
    headerName: "Category",
    width: 150,
    editable: true,
  },
  {
    field: "Account",
    headerName: "Account",
    width: 100,
    editable: true,
  },
  {
    field: "Vendor",
    headerName: "Vendor",
    width: 150,
    editable: true,
  },
  {
    field: "Memo",
    headerName: "Memo",
    width: 200,
    editable: true,
  },
];

export default function Dashboard() {
  const apiRef = useGridApiRef();
  const { dashboard } = useLoaderData();

  return (
    <Box sx={{ height: "80vh", maxWidth: "90vw" }}>
      {dashboard?.transactions && (
        <DataGrid
          apiRef={apiRef}
          getRowId={(row) => row.transactionID}
          rows={dashboard?.transactions}
          columns={newColumns}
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
      )}
      <Button
        onClick={() => {
          let newRow = { id: Math.random(), firstName: "test" };
          apiRef.current.updateRows([newRow]);
        }}
      >
        add row
      </Button>
    </Box>
  );
}
