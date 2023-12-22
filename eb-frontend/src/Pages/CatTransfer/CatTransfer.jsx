import {
  GridActionsCellItem,
  GridToolbarContainer,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarQuickFilter,
  useGridApiContext,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router-dom";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete } from "@mui/icons-material";
import { Alert, Button, Snackbar } from "@mui/material";
import { useRef, useState } from "react";
import { dataGridCurrency, equalRow } from "../../utils/common";
import { dateColumn, categoryColumn } from "../../Components/CustomColumns";
import { DateTime } from "luxon";
async function autoCatTrans() {
  await fetchWrapper({
    method: "POST",
    url: "envelope-transfer/autoTransfer",
  });
}

async function saveCatTransferRow(updatedRow, apiRef) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: updatedRow.catTranDate.toISODate(),
        newRow: undefined,
        catTranID: undefined,
      },
    });

    //delete temp row
    apiRef.current.updateRows([{ ...updatedRow, _action: "delete" }]);

    updatedRow.newRow = false;
    updatedRow.catTranID = response.insertId;
    console.log(response);
  } else {
    const response = await fetchWrapper({
      method: "PATCH",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: updatedRow.catTranDate.toISODate(),
        newRow: undefined,
      },
    });
    console.log(response);
  }
  return updatedRow;
}

async function deleteCatTransferRow(row, apiRef) {
  if (!row.newRow)
    await fetchWrapper({
      method: "DELETE",
      url: "envelope-transfer",
      body: { id: row.catTranID },
    });
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
}

//TODO: move to stripedDataGrid
function TableToolbar() {
  const revalidator = useRevalidator();
  const apiRef = useGridApiContext();
  const nextCatTranID = useRef(0);

  return (
    <GridToolbarContainer sx={{ justifyContent: "space-between" }}>
      <div>
        <GridToolbarDensitySelector />
        <GridToolbarExport />
        <Button
          startIcon={<Add />}
          size="small"
          onClick={() => {
            let newRow = {
              catTranID: nextCatTranID.current--,
              catTranDate: DateTime.now(),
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
        <Button
          size="small"
          onClick={async () => {
            await autoCatTrans();
            revalidator.revalidate();
          }}
        >
          Got Paid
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
      ...dateColumn,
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
      ...categoryColumn(categories),
    },
    {
      field: "toCategoryID",
      headerName: "To Envelope",
      preProcessEditCellProps: (params) => {
        const hasError =
          params.otherFieldsProps.fromCategoryID.value === params.props.value;
        return { ...params.props, error: hasError };
      },
      ...categoryColumn(categories),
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
          key="delete"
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
        processRowUpdate={async (updatedRow, originalRow) => {
          if (updatedRow.newRow || !equalRow(updatedRow, originalRow))
            return await saveCatTransferRow(updatedRow, apiRef);
          else return originalRow;
        }}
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
