import { useLoaderData } from "react-router-dom";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "@mui/x-data-grid";
import { Add, Delete } from "@mui/icons-material";
import { currencyColumn } from "../../Components/CustomColumns";

function TableToolbar({ addAccount }) {
  return (
    <Toolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <ToolbarButton
        render={(props) => (
          <Button
            {...props}
            startIcon={<Add />}
            onClick={(event) => {
              props.onClick?.(event);
              addAccount();
            }}
          >
            Add Account
          </Button>
        )}
      />
    </Toolbar>
  );
}

export function AccountSettings() {
  const { accounts = [] } = useLoaderData();
  const apiRef = useGridApiRef();
  const nextAccountIDRef = useRef(0);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();

  const handleClose = () => {
    setSelectedRow(null);
    setOpenDeleteDialog(false);
  };

  function addAccount() {
    let newRow = {
      accountID: nextAccountIDRef.current--,
      accountName: "",
      newRow: true,
    };
    apiRef.current.updateRows([newRow]);
    apiRef.current.startRowEditMode({
      id: newRow.accountID,
      fieldToFocus: "accountName",
    });
  }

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
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "startingBalance",
      headerName: "Starting Balance",
      ...currencyColumn,
      width: 150,
      sortable: false,
      preProcessEditCellProps: (params) => {
        const hasError =
          Boolean(params.props.value) &&
          (isNaN(parseFloat(params.props.value)) || params.props.value <= 0);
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
      renderCell: (params) => (
        <GridActionsCell {...params}>
          <GridActionsCellItem
            icon={<Delete />}
            label="Delete"
            onClick={() => {
              deleteAccount(params.row);
            }}
          />
        </GridActionsCell>
      ),
    },
  ];

  return (
    <>
      <StripedDataGrid
        apiRef={apiRef}
        rows={accounts}
        columns={columns}
        getRowId={(row) => row.accountID}
        density="compact"
        editMode="row"
        autoPageSize
        disableRowSelectionOnClick
        showToolbar
        slots={{ toolbar: TableToolbar }}
        slotProps={{ toolbar: { addAccount } }}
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
