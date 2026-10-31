import {
  ExportCsv,
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete, FileDownload, Paid } from "@mui/icons-material";
import {
  Alert,
  Button,
  MenuItem,
  Select,
  Snackbar,
  Tooltip,
} from "@mui/material";
import { useRef, useState } from "react";
import { currencyFormatter, equalRow } from "../../utils/common";
import { currencyColumn } from "../../Components/CustomColumns";
import { dateColumn, categoryColumn } from "../../Components/CustomColumns";
import { DateTime } from "luxon";
import { Stack } from "@mui/system";
import useSSEvents from "../../Hooks/useSSEvents";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";

// Stable fallback, so the grid doesn't reset its rows on every render
const NO_ROWS = [];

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
    gridRowID: nextId,
    catTranDate: DateTime.now(),
    fromCategoryID: 1, //Available to Budget
    toCategoryID: "",
    newRow: true,
  },
) {
  apiRef.current.setSortModel([{ field: "newRow", sort: "desc" }]);
  apiRef.current.updateRows([newRow]);
  apiRef.current.startRowEditMode({ id: newRow.gridRowID ?? newRow.catTranID });
}

async function saveCatTransferRow(updatedRow) {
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
        gridRowID: undefined,
      },
    });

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
        gridRowID: undefined,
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

//TODO: move to stripedDataGrid
function TableToolbar({
  apiRef,
  density,
  onDensityChange,
  autoTransferTotal,
  setSnackbar,
}) {
  const revalidator = useRevalidator();
  const nextCatTranIDRef = useRef(0);

  return (
    <Toolbar sx={{ justifyContent: "space-between" }}>
      <Stack direction="row" spacing={1.5}>
        <Select
          size="small"
          value={density}
          aria-label="Row density"
          onChange={(event) => onDensityChange(event.target.value)}
        >
          <MenuItem value="compact">Compact</MenuItem>
          <MenuItem value="standard">Standard</MenuItem>
          <MenuItem value="comfortable">Comfortable</MenuItem>
        </Select>
        <ExportCsv
          render={(props) => (
            <ToolbarButton {...props} aria-label="Export CSV">
              <FileDownload fontSize="small" />
            </ToolbarButton>
          )}
        />
        <ToolbarButton
          render={(props) => (
            <Button
              {...props}
              startIcon={<Add />}
              size="small"
              onClick={(event) => {
                props.onClick?.(event);
                insertCatTransferRow(apiRef, nextCatTranIDRef.current--);
              }}
            >
              Add row
            </Button>
          )}
        />
        <Tooltip
          placement="top"
          describeChild
          title={
            autoTransferTotal > 0
              ? `Requires ${currencyFormatter.format(
                  autoTransferTotal,
                )} in Available to Budget`
              : "No transfers to make"
          }
          arrow
        >
          <ToolbarButton
            render={(props) => (
              <Button
                {...props}
                startIcon={<Paid />}
                size="small"
                onClick={async (event) => {
                  props.onClick?.(event);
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
            )}
          />
        </Tooltip>
      </Stack>
      <DataGridQuickFilter
        label="Search transfers"
        clearLabel="Clear transfer search"
      />
    </Toolbar>
  );
}

export default function CatTransfer() {
  const apiRef = useGridApiRef();
  const revalidator = useRevalidator();
  useSSEvents(apiRef, "categoryTransfer", "catTranID");
  const { catTransfer, categories, autoTransferTotal } = useLoaderData();
  const [snackbar, setSnackbar] = useState(null);
  const [density, setDensity] = useState("compact");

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
      renderCell: (params) => (
        <GridActionsCell {...params}>
          <GridActionsCellItem
            icon={<Delete />}
            label="Delete"
            onClick={() => {
              deleteCatTransferRow(params.row, apiRef, revalidator);
            }}
            showInMenu
          />
        </GridActionsCell>
      ),
    },
  ];

  return (
    <>
      <StripedDataGrid
        apiRef={apiRef}
        getRowId={(row) => row.gridRowID ?? row.catTranID}
        rows={catTransfer ?? NO_ROWS}
        columns={columns}
        showToolbar
        pageSizeOptions={[5]}
        slots={{ toolbar: TableToolbar }}
        slotProps={{
          toolbar: {
            apiRef,
            density,
            onDensityChange: setDensity,
            autoTransferTotal,
            setSnackbar,
          },
        }}
        autoPageSize
        density={density}
        editMode="row"
        // checkboxSelection
        disableRowSelectionOnClick
        processRowUpdate={async (updatedRow, originalRow) => {
          if (updatedRow.newRow || !equalRow(updatedRow, originalRow)) {
            const savedRow = await saveCatTransferRow(updatedRow);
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
