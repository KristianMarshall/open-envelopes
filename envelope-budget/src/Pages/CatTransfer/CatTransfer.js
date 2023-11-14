import Box from "@mui/material/Box";
import {
  GridToolbarColumnsButton,
  GridToolbarContainer,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarFilterButton,
  GridToolbarQuickFilter,
  useGridApiContext,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import StripedDataGrid, {
  dataGridCurrency,
  calcTableWidth,
} from "../../Components/Common/StripedDataGrid";
import { Add } from "@mui/icons-material";
import { Button } from "@mui/material";
import { useRef } from "react";

export async function loader() {
  const [catTransfer, categories] = await Promise.all([
    fetchWrapper("envelope-transfer"),
    fetchWrapper("category"),
  ]);
  return { catTransfer, categories };
}

async function saveCatTransferRow(updatedRow, apiRef) {
  let response;
  // try {
  if (updatedRow.newRow) {
    updatedRow.newRow = false;
    response = await fetchWrapper("POST", "envelope-transfer", {
      ...updatedRow,
      newRow: undefined,
      catTranID: undefined,
    });

    //delete temp row
    apiRef.current.updateRows([{ ...updatedRow, _action: "delete" }]);

    updatedRow.catTranID = response.insertId;
    console.log(response);
  } else {
    response = await fetchWrapper("PATCH", "envelope-transfer", updatedRow);
    console.log(response);
  }
  // } catch (error) {
  //   console.error(error);
  // }
  return updatedRow;
}

function TableToolbar() {
  const apiRef = useGridApiContext();
  const nextCatTranID = useRef(0);

  return (
    <GridToolbarContainer sx={{ justifyContent: "space-between" }}>
      <div>
        <GridToolbarColumnsButton />
        <GridToolbarFilterButton />
        <GridToolbarDensitySelector />
        <GridToolbarExport />
        <Button
          startIcon={<Add />}
          size="small"
          onClick={() => {
            let newRow = {
              catTranID: nextCatTranID.current--,
              catTranDate: new Date(),
              newRow: true,
            };
            apiRef.current.updateRows([newRow]);
            apiRef.current.startRowEditMode({ id: newRow.catTranID });
          }}
        >
          add row
        </Button>
      </div>
      <GridToolbarQuickFilter />
    </GridToolbarContainer>
  );
}

export default function CatTransfer() {
  const apiRef = useGridApiRef();
  const { catTransfer, categories } = useLoaderData();

  const columns = [
    {
      field: "catTranDate",
      headerName: "Date",
      type: "date",
      width: 135,
      editable: true,
      valueGetter: (params) => {
        if (!params.value) return params.value;
        return new Date(params.value);
      },
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return params.value.toDateString();
      },
    },
    {
      field: "catTranAmt",
      headerName: "Amount",
      type: "number",
      width: 120,
      editable: true,
      valueFormatter: dataGridCurrency,
    },
    {
      field: "fromCategoryID",
      headerName: "From Envelope",
      type: "singleSelect",
      valueOptions: categories.map((c) => ({
        value: c.categoryID,
        label: c.categoryName,
      })),
      width: 180,
      editable: true,
    },
    {
      field: "toCategoryID",
      headerName: "To Envelope",
      type: "singleSelect",
      valueOptions: categories.map((c) => ({
        value: c.categoryID,
        label: c.categoryName,
      })),
      width: 180,
      editable: true,
    },
    {
      field: "catTranMemo",
      headerName: "Memo",
      width: 200,
      editable: true,
    },
    {
      field: "newRow",
      headerName: "New Row",
      width: 0,
      editable: false,
      hideable: false,
    },
  ];

  return (
    <Box sx={{ height: "90dvh", maxWidth: calcTableWidth(columns) }}>
      <StripedDataGrid
        apiRef={apiRef}
        getRowId={(row) => row.catTranID}
        rows={catTransfer || []}
        columns={columns}
        pageSizeOptions={[5]}
        slots={{ toolbar: TableToolbar }}
        slotProps={{
          toolbar: {
            showQuickFilter: true,
          },
        }}
        autoPageSize
        density="compact"
        editMode="row"
        // checkboxSelection
        disableRowSelectionOnClick
        processRowUpdate={(updatedRow, originalRow) =>
          saveCatTransferRow(updatedRow, apiRef)
        }
        initialState={{
          sorting: {
            sortModel: [{ field: "newRow", sort: "desc" }],
          },
          columns: {
            columnVisibilityModel: {
              newRow: false,
            },
          },
        }}
      />
    </Box>
  );
}
