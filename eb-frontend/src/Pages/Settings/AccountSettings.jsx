import { useLoaderData } from "react-router-dom";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { useContext, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import { GridActionsCellItem, useGridApiRef } from "@mui/x-data-grid";
import { Add, Delete } from "@mui/icons-material";
import { dataGridCurrency } from "../../utils/common";
import { SnackBarContext } from "../../Context";

export function AccountSettings() {
  const { accounts = [] } = useLoaderData();
  const { setSnackbar } = useContext(SnackBarContext);
  const apiRef = useGridApiRef();
  const nextAccountID = useRef(0);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();

  const handleClose = () => {
    setSelectedRow(null);
    setOpenDeleteDialog(false);
  };

  async function updateAccount(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "account",
      body: {
        ...updatedRow,
        accountID: updatedRow.newRow ? undefined : updatedRow.accountID,
        balance: undefined,
        pendingBalance: undefined,
        newRow: undefined,
      },
    });

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      apiRef.current.updateRows([
        { accountID: updatedRow.accountID, _action: "delete" },
      ]);
      updatedRow.accountID = response.insertId;
    }

    return updatedRow;
  }

  async function deleteAccount(row, confirmed) {
    if (
      row.pendingBalance !== 0 &&
      row.startingBalance !== row.pendingBalance &&
      !confirmed
    ) {
      setSelectedRow(row);
      setOpenDeleteDialog(true);
      return;
    }

    try {
      if (!row.newRow)
        await fetchWrapper({
          method: "DELETE",
          url: "account",
          body: { id: row.accountID },
        });
      apiRef.current.updateRows([
        { accountID: row.accountID, _action: "delete" },
      ]);
    } catch (error) {
      console.warn(error);
    }
  }

  const columns = [
    {
      field: "accountName",
      headerName: "Account Name",
      type: "string",
      width: 150,
      editable: true,
      sortable: false,
    },
    {
      field: "startingBalance",
      headerName: "Starting Balance",
      type: "number",
      sortable: false,
      width: 150,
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
      field: "accountHidden",
      headerName: "Hidden",
      type: "boolean",
      sortable: false,
      width: 100,
      editable: true,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (params) => {
        return [
          <GridActionsCellItem
            icon={<Delete />}
            key="delete"
            label="Delete"
            onClick={() => {
              deleteAccount(params.row);
            }}
          />,
        ];
      },
    },
  ];

  return (
    <>
      <Button
        startIcon={<Add />}
        onClick={() => {
          let newRow = {
            accountID: nextAccountID.current--,
            accountName: "New Account",
            newRow: true,
          };
          apiRef.current.updateRows([newRow]);
          apiRef.current.startRowEditMode({
            id: newRow.accountID,
            fieldToFocus: "accountName",
          });
        }}
      >
        Add Account
      </Button>
      <StripedDataGrid
        apiRef={apiRef}
        rows={accounts}
        columns={columns}
        getRowId={(row) => row.accountID}
        autoHeight
        density="compact"
        editMode="row"
        //checkboxSelection
        disableRowSelectionOnClick
        processRowUpdate={(updatedRow, originalRow) => {
          if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
            return updateAccount(updatedRow);
          } else return originalRow;
        }}
      />
      <Dialog
        open={openDeleteDialog}
        onClose={handleClose}
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
      >
        <DialogTitle id="alert-dialog-title">Account Has Balance</DialogTitle>
        <DialogContent>
          <DialogContentText id="alert-dialog-description">
            This account currently has a balance. You can either move the
            balance before deleting the account or it will be removed from your
            &ldquo;Available to Budget&rdquo; envelope.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancel</Button>
          <Button
            onClick={() => {
              deleteAccount({ ...selectedRow }, true);
              handleClose();
            }}
            autoFocus
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
