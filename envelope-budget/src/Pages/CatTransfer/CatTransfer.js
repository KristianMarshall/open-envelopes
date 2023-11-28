import {
  GridActionsCellItem,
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
} from "../../Components/Common/StripedDataGrid";
import { Add, Delete } from "@mui/icons-material";
import { Alert, Button, Snackbar } from "@mui/material";
import { useRef, useState } from "react";

export async function loader() {
  const [catTransfer, categories] = await Promise.all([
    fetchWrapper({ url: "envelope-transfer" }),
    fetchWrapper({ url: "category" }),
  ]);
  //remove "Transfer" category from categories
  categories.splice(1, 1);
  return { catTransfer, categories };
}

async function saveCatTransferRow(updatedRow, apiRef) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({method: "POST", url: "envelope-transfer", body: {
      ...updatedRow,
      newRow: undefined,
      catTranID: undefined,
    }});

    //delete temp row
    apiRef.current.updateRows([{ ...updatedRow, _action: "delete" }]);

    updatedRow.newRow = false;
    updatedRow.catTranID = response.insertId;
    console.log(response);
  } else {
    const response = await fetchWrapper({method: "PATCH", url:"envelope-transfer", body: {
      ...updatedRow,
      newRow: undefined,
    }});
    console.log(response);
  }
  return updatedRow;
}

async function deleteCatTransferRow(row, apiRef) {
  if (!row.newRow)
    await fetchWrapper({method: "DELETE", url: "envelope-transfer", body: { id: row.catTranID }});
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
}

//TODO: move to stripedDataGrid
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
              fromCategoryID: 1, //Available to Budget
              toCategoryID: "",
              newRow: true,
            };
            apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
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
  const [snackbar, setSnackbar] = useState(null);

  const columns = [
    {
      field: "catTranDate",
      headerName: "Date",
      type: "date",
      width: 135,
      editable: true,
      valueFormatter: (params) => {
        if (!params.value) return params.value;
        return new Date(params.value).toDateString();
      },
    },
    {
      field: "catTranAmt",
      headerName: "Amount",
      type: "number",
      width: 120,
      editable: true,
      valueFormatter: dataGridCurrency,
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value <= 0;
        if (hasError)
          setSnackbar({
            children: "Amount must be greater than 0",
            severity: "error",
          });
        return { ...params.props, error: hasError };
      },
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
      preProcessEditCellProps: (params) => {
        const hasError =
          params.otherFieldsProps.toCategoryID.value === params.props.value;
        //TODO: maybe try this for error message https://mui.com/material-ui/react-snackbar/#notistack
        if (hasError)
          setSnackbar({
            children: "Cannot transfer to same envelope",
            severity: "error",
          });
        return { ...params.props, error: hasError };
      },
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
      preProcessEditCellProps: (params) => {
        const hasError =
          params.otherFieldsProps.fromCategoryID.value === params.props.value;
        return { ...params.props, error: hasError };
      },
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
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (params) => [
        <GridActionsCellItem
          icon={<Delete />}
          label="Delete"
          onClick={() => {
            deleteCatTransferRow(params.row, apiRef);
          }}
          showInMenu
        />,
      ],
    },
  ];

  return (
    <>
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
      {!!snackbar && (
        <Snackbar
          open
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          onClose={() => setSnackbar(null)}
          autoHideDuration={6000}
        >
          <Alert {...snackbar} onClose={() => setSnackbar(null)} />
        </Snackbar>
      )}
    </>
  );
}
