import {
  GridActionsCellItem,
  GridToolbarContainer,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarQuickFilter,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router-dom";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete, Paid } from "@mui/icons-material";
import { Alert, Button, Snackbar, Tooltip } from "@mui/material";
import { useContext, useEffect, useRef, useState } from "react";
import {
  currencyFormatter,
  equalRow,
  removeFunctionFromArray,
} from "../../utils/common";
import { currencyColumn } from "../../Components/CustomColumns";
import { dateColumn, categoryColumn } from "../../Components/CustomColumns";
import { DateTime } from "luxon";
import { Stack } from "@mui/system";
import { StateContext } from "../../Context";

async function autoCatTrans() {
  const result = await fetchWrapper({
    method: "POST",
    url: "envelope-transfer/autoTransfer",
  });
  return result;
}

async function insertCatTransferRow(
  apiRef,
  nextId,
  newRow = {
    catTranID: nextId,
    catTranDate: DateTime.now(),
    fromCategoryID: 1, //Available to Budget
    toCategoryID: "",
    newRow: true,
  }
) {
  apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
  apiRef.current.updateRows([newRow]);
  apiRef.current.startRowEditMode({ id: newRow.catTranID });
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
  } else {
    await fetchWrapper({
      method: "PATCH",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: updatedRow.catTranDate.toISODate(),
        newRow: undefined,
      },
    });
  }
  return updatedRow;
}

async function deleteCatTransferRow(row, apiRef, revalidator) {
  if (!row.newRow) {
    await fetchWrapper({
      method: "DELETE",
      url: "envelope-transfer",
      body: { id: row.catTranID },
    });
    //TODO still bad
    revalidator.revalidate();
  }
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
}

export default function CatTransfer() {
  const apiRef = useGridApiRef();
  const revalidator = useRevalidator();
  const stateContext = useContext(StateContext);
  const { catTransfer, categories, autoTransferTotal } = useLoaderData();
  const [snackbar, setSnackbar] = useState(null);
  const [tableData] = useState(catTransfer || []);

  const updateTableFromEvent = (event) => {
    if (event.table === "categoryTransfer")
      apiRef.current.updateRows([event.data]);
  };

  //Add event listener to update table when new event is received
  useEffect(() => {
    stateContext.eventCallbacks.current.push(updateTableFromEvent);
    return () => {
      stateContext.eventCallbacks.current = removeFunctionFromArray(
        stateContext.eventCallbacks.current,
        updateTableFromEvent
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  //TODO: move to stripedDataGrid
  function TableToolbar() {
    const revalidator = useRevalidator();
    const nextCatTranID = useRef(0);

    return (
      <GridToolbarContainer sx={{ justifyContent: "space-between" }}>
        <Stack direction="row" spacing={1.5}>
          <GridToolbarDensitySelector />
          <GridToolbarExport />
          <Button
            startIcon={<Add />}
            size="small"
            onClick={() =>
              insertCatTransferRow(apiRef, nextCatTranID.current--)
            }
          >
            add row
          </Button>
          <Tooltip
            placement="top"
            title={
              autoTransferTotal > 0
                ? `Requires ${currencyFormatter.format(
                    autoTransferTotal
                  )} in Available to Budget`
                : "No transfers to make"
            }
            arrow
          >
            <Button
              startIcon={<Paid />}
              size="small"
              onClick={async () => {
                const result = await autoCatTrans();
                if (result.affectedRows === 0)
                  setSnackbar({
                    children: "No transfers to make",
                    severity: "info",
                  });
                else revalidator.revalidate();
              }}
            >
              Got Paid
            </Button>
          </Tooltip>
        </Stack>
        <GridToolbarQuickFilter />
      </GridToolbarContainer>
    );
  }

  const columns = [
    {
      field: "catTranDate",
      headerName: "Date",
      ...dateColumn,
    },
    {
      field: "catTranAmt",
      headerName: "Amount",
      ...currencyColumn,
      preProcessEditCellProps: (params) => {
        const hasError =
          isNaN(parseFloat(params.props.value)) || params.props.value <= 0;
        if (hasError)
          setSnackbar({
            children: "Amount must be a number and greater than 0",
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
            deleteCatTransferRow(params.row, apiRef, revalidator);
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
        rows={tableData}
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
          if (updatedRow.newRow || !equalRow(updatedRow, originalRow)) {
            const savedRow = await saveCatTransferRow(updatedRow, apiRef);
            //TODO this is very BAD and i don't know how to fix it nicely. it is here to update the account balance in the layout route
            revalidator.revalidate();
            return savedRow;
          } else return originalRow;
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
