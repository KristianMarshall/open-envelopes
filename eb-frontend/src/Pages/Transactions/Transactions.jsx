import { Add, CallSplit, Delete } from "@mui/icons-material";
import { Button } from "@mui/material";
import {
  GridToolbarContainer,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarQuickFilter,
  useGridApiContext,
  useGridApiRef,
  GridActionsCellItem,
} from "@mui/x-data-grid";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData, useRevalidator } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { equalRow } from "../../utils/common";
import {
  dateColumn,
  categoryColumn,
  currencyColumn,
} from "../../Components/CustomColumns";
import {
  AccountEditCell,
  VendorEditCell,
} from "../../Components/CustomEditCells";
import { DateTime } from "luxon";
import useSSEvents from "../../Hooks/useSSEvents";

const TRANSACTION_SORT_MODEL = [{ field: "sortOrder", sort: "desc" }];
// 1e13 ms ≈ 317 years; spacing priorities by this amount keeps date offsets from altering priority tiers
const DATE_SORT_SCALE = 1e13;
const PENDING_PRIORITY = 2;
const NEW_ROW_PRIORITY = 1;
const DEFAULT_PRIORITY = 0;
const UNKNOWN_DATE_VALUE = Number.MIN_SAFE_INTEGER;

const parseTransactionDate = (row) => {
  if (row?.transactionDate instanceof DateTime) return row.transactionDate;
  const parsed = DateTime.fromISO(row?.transactionDate || "");
  return parsed.isValid ? parsed : null;
};

//TODO: move to stripedDataGrid
function TableToolbar({ nextTransactionID }) {
  const apiRef = useGridApiContext();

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
              transactionID: nextTransactionID.current--,
              transactionDate: DateTime.now(),
              categoryID: "",
              accountID: "",
              vendorID: "",
              transactionPending: 0,
              newRow: true,
            };
            apiRef.current.setSortModel(TRANSACTION_SORT_MODEL);
            apiRef.current.updateRows([newRow]);
            apiRef.current.startRowEditMode({
              id: newRow.transactionID,
              fieldToFocus: "transactionAmt",
            });
          }}
        >
          add row
        </Button>
      </div>
      <GridToolbarQuickFilter />
    </GridToolbarContainer>
  );
}

async function saveTransactionRow(updatedRow, apiRef) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "transaction",
      body: {
        ...updatedRow,
        transactionDate:
          updatedRow.transactionDate instanceof DateTime
            ? updatedRow.transactionDate.toISODate()
            : updatedRow.transactionDate,
        vendorID: updatedRow.vendorID || undefined,
        newRow: undefined,
        transactionID: undefined,
      },
    });

    //delete temp row
    apiRef.current.updateRows([{ ...updatedRow, _action: "delete" }]);

    updatedRow.newRow = false;
    updatedRow.transactionID = response.insertId;
  } else {
    await fetchWrapper({
      method: "PATCH",
      url: "transaction",
      body: {
        ...updatedRow,
        vendorID: updatedRow.vendorID || undefined,
        transactionDate:
          updatedRow.transactionDate instanceof DateTime
            ? updatedRow.transactionDate.toISODate()
            : updatedRow.transactionDate,
        newRow: undefined,
      },
    });
  }

  return updatedRow;
}

async function deleteTransactionRow(row, apiRef, revalidator) {
  if (!row.newRow)
    await fetchWrapper({
      method: "DELETE",
      url: "transaction",
      body: { id: row.transactionID },
    });
  apiRef.current.updateRows([{ ...row, _action: "delete" }]);
  //TODO this is very BAD and i don't know how to fix it nicely. it is here to update the account balance in the layout route
  revalidator.revalidate();
}

async function splitTransactionRow(row, apiRef, nextTransactionID) {
  const rowMode = apiRef.current.getRowMode(row.transactionID);
  const currentRow =
    rowMode === "edit"
      ? apiRef.current.getRowWithUpdatedValues(row.transactionID)
      : row;

  const transactionTotal = currentRow.transactionAmt;

  const newMemo = currentRow.transactionMemo?.includes("(split)")
    ? currentRow.transactionMemo
    : (currentRow.transactionMemo || "") + "(split)";

  if (rowMode === "edit")
    await apiRef.current.stopRowEditMode({ id: currentRow.transactionID });

  //Update original row with half the amount
  currentRow.transactionAmt = Number(
    (currentRow.transactionAmt / 2).toFixed(2)
  );
  currentRow.transactionMemo = newMemo;
  currentRow.newRow = false;
  //TODO: screen doesn't update after this
  await apiRef.current.updateRows([currentRow]);

  //Create new split row with half the amount
  let newRow = {
    transactionID: nextTransactionID,
    transactionDate: currentRow.transactionDate,
    transactionAmt: transactionTotal - currentRow.transactionAmt,
    categoryID: currentRow.categoryID,
    accountID: currentRow.accountID,
    vendorID: currentRow.vendorID,
    transactionPending: currentRow.transactionPending,
    transactionMemo: newMemo,
    newRow: true,
    skipRowEqualCheck: true,
  };
  apiRef.current.setSortModel(TRANSACTION_SORT_MODEL);
  apiRef.current.updateRows([newRow]);

  //Start editing the new row
  apiRef.current.startRowEditMode({
    id: newRow.transactionID,
    fieldToFocus: "categoryID",
  });

  saveTransactionRow(currentRow, apiRef);
}

export default function Transactions() {
  const revalidator = useRevalidator();
  const apiRef = useGridApiRef();
  const nextTransactionID = useRef(0);
  useSSEvents(apiRef, "transaction");
  const { transactions, accounts, categories, vendors } = useLoaderData();
  const [tableData] = useState(transactions || []);

  useEffect(() => {
    apiRef.current.setSortModel(TRANSACTION_SORT_MODEL);
  }, [apiRef]);

  const columns = [
    {
      field: "sortOrder",
      headerName: "Sort Order",
      valueGetter: (params) => {
        const isPending = Boolean(params.row?.transactionPending);
        const isNew = Boolean(params.row?.newRow);
        const priority = isPending
          ? PENDING_PRIORITY
          : isNew
          ? NEW_ROW_PRIORITY
          : DEFAULT_PRIORITY;
        const dateValue = parseTransactionDate(params.row);
        const safeDate = dateValue ? dateValue.toMillis() : UNKNOWN_DATE_VALUE;
        return priority * DATE_SORT_SCALE + safeDate;
      },
      sortable: true,
      filterable: false,
      hideable: false,
      disableColumnMenu: true,
      width: 0, // kept hidden via columnVisibilityModel
    },
    {
      field: "transactionDate",
      headerName: "Date",
      ...dateColumn,
    },
    {
      field: "transactionAmt",
      headerName: "Amount",
      ...currencyColumn,
    },
    {
      field: "categoryID",
      headerName: "Envelope",
      ...categoryColumn(categories),
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "accountID",
      headerName: "Account",
      width: 150,
      editable: true,
      type: "singleSelect",
      getOptionValue: (value) => value?.accountID || "",
      getOptionLabel: (value) => value.accountName,
      valueOptions: accounts || [],
      renderEditCell: (params) => <AccountEditCell {...params} />,
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "vendorID",
      headerName: "Vendor",
      width: 150,
      editable: true,
      type: "singleSelect",
      getOptionValue: (value) => value?.vendorID || "",
      getOptionLabel: (value) => value.vendorName,
      valueOptions: vendors || [],
      renderEditCell: (params) => <VendorEditCell {...params} />,
    },
    {
      field: "transactionMemo",
      headerName: "Memo",
      width: 180,
      editable: true,
    },
    {
      field: "transactionPending",
      headerName: "Pending",
      type: "boolean",
      width: 50,
      editable: true,
    },
    {
      field: "newRow",
      headerName: "New Row",
      type: "boolean",
      width: 50,
      editable: false,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (params) => [
        <GridActionsCellItem
          icon={<CallSplit />}
          key="split"
          label="Split"
          onClick={() => {
            splitTransactionRow(
              params.row,
              apiRef,
              nextTransactionID.current--
            );
          }}
          showInMenu
        />,
        <GridActionsCellItem
          icon={<Delete />}
          key="delete"
          label="Delete"
          onClick={() => {
            deleteTransactionRow(params.row, apiRef, revalidator);
          }}
          showInMenu
        />,
      ],
    },
  ];

  return (
    <StripedDataGrid
      apiRef={apiRef}
      getRowId={(row) => row.transactionID}
      rows={tableData}
      columns={columns}
      //pageSizeOptions={[5]}
      slots={{ toolbar: TableToolbar }}
      slotProps={{
        toolbar: {
          showQuickFilter: true,
          nextTransactionID,
        },
      }}
      autoPageSize
      density="compact"
      editMode="row"
      //checkboxSelection
      disableRowSelectionOnClick
      processRowUpdate={async (updatedRow, originalRow) => {
        if (
          updatedRow.skipRowEqualCheck ||
          !equalRow(updatedRow, originalRow)
        ) {
          delete updatedRow.skipRowEqualCheck;
          const savedRow = await saveTransactionRow(updatedRow, apiRef);
          //TODO this is very BAD and i don't know how to fix it nicely. it is here to update the account balance in the layout route
          revalidator.revalidate();
          return savedRow;
        } else return originalRow;
      }}
      sortModel={TRANSACTION_SORT_MODEL}
      initialState={{
        sorting: {
          sortModel: TRANSACTION_SORT_MODEL,
        },
        columns: {
          columnVisibilityModel: {
            sortOrder: false,
            newRow: false,
          },
        },
      }}
    />
  );
}
