import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { use, useRef, useState } from "react";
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
  useGridApiRef,
} from "#mui-x/dataGrid";
import { Add, Delete } from "@mui/icons-material";
import { currencyColumn } from "../../Components/CustomColumns";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import UndoRedoButtons from "../../Components/UndoRedoButtons";
import { useGridRowHistory } from "#mui-x/gridHistory";
import { StateContext } from "../../Context";
import useSSEvents from "../../Hooks/useSSEvents";

// The row as the API takes it: the balances are derived, and the start
// transaction and net worth setting are managed by the server
function accountBody(row) {
  return {
    ...row,
    accountID: row.newRow ? undefined : row.accountID,
    balance: undefined,
    pendingBalance: undefined,
    startTransactionID: undefined,
    accountInNetWorth: undefined,
    newRow: undefined,
  };
}

// Undo/redo save through these. A balance of 0 tells the server to remove the
// start transaction (the account had no starting balance before)
function saveAccountStep(row) {
  return fetchWrapper({
    method: "PATCH",
    url: "account",
    body: { ...accountBody(row), startingBalance: row.startingBalance ?? 0 },
  });
}

// A deleted account comes back under its old ID, which transactions reference
function restoreAccount(row) {
  return fetchWrapper({
    method: "POST",
    url: "account",
    body: {
      ...accountBody(row),
      accountID: row.accountID,
      startingBalance: row.startingBalance ?? undefined,
      accountInNetWorth: row.accountInNetWorth,
    },
  });
}

function removeAccount(row) {
  return fetchWrapper({
    method: "DELETE",
    url: "account",
    body: { id: row.accountID },
  });
}

// The database holds booleans as 0/1; the grid's edits make them true/false
const toGridAccount = (account) => ({
  ...account,
  accountHidden: Boolean(account.accountHidden),
});

// Another session's undo brought a deleted account back: its event holds only
// the cleared end, so the full row comes from the server
async function fetchAccountRow(accountID) {
  const accounts = await fetchWrapper({ url: "account/settings" });
  const account = accounts.find((row) => row.accountID === accountID);
  return account && toGridAccount(account);
}

function TableToolbar({ addAccount }) {
  return (
    <Toolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <UndoRedoButtons />
      <ToolbarActionButton
        label="Add Account"
        Icon={Add}
        onClick={addAccount}
      />
    </Toolbar>
  );
}

export function AccountSettings() {
  const { accounts: loadedAccounts = [] } = useLoaderData();
  // The grid takes its rows from the loader once and keeps them current
  // itself. Rows that follow every loader refresh would let a refresh that
  // started before an undo land after it with older data, which makes the
  // grid drop its undo history.
  const [accounts] = useState(() => loadedAccounts.map(toGridAccount));
  const apiRef = useGridApiRef();
  // An account that transactions use is only ended when deleted, not removed
  useSSEvents(apiRef, "account", "accountID", {
    isRemoved: (data) => Boolean(data.endTransactionID),
    fetchRow: fetchAccountRow,
  });
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // Undo/redo: edits, added accounts and deleted accounts
  const history = useGridRowHistory(apiRef, {
    getRowId: (row) => row.accountID,
    isNewRow: (row) => Boolean(row.newRow),
    ignoreFields: [
      "newRow",
      "balance",
      "pendingBalance",
      "startTransactionID",
      "accountInNetWorth",
    ],
    save: saveAccountStep,
    restore: restoreAccount,
    remove: removeAccount,
    // The sidebar's balances and the rows follow the server
    onChange: () => revalidator.revalidate(),
    onError: (error) =>
      setSnackbar({ children: error.message, severity: "error" }),
  });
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
      body: accountBody(updatedRow),
    });
    if (response.startTransactionID !== undefined)
      updatedRow.startTransactionID = response.startTransactionID;

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      apiRef.current.updateRows([
        { accountID: updatedRow.accountID, _action: "delete" },
      ]);
      updatedRow.accountID = response.insertId;
      // The grid keeps its own rows, so add the saved row under its new ID
      apiRef.current.updateRows([{ ...updatedRow }]);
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
      if (!row.newRow) await removeAccount(row);
      history.recordDelete(row);
      apiRef.current.updateRows([
        { accountID: row.accountID, _action: "delete" },
      ]);
      revalidator.revalidate();
    } catch (error) {
      // The row stays: the server didn't delete or end the account
      console.warn(error);
      setSnackbar({ children: error.message, severity: "error" });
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
        editMode="row"
        autoPageSize
        disableRowSelectionOnClick
        showToolbar
        slots={{ toolbar: TableToolbar }}
        slotProps={{ toolbar: { addAccount } }}
        historyEventHandlers={history.historyEventHandlers}
        processRowUpdate={async (updatedRow, originalRow) => {
          if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
            const savedRow = await updateAccount(updatedRow);
            // Keep the balances (the delete warning reads them) current
            const change =
              (savedRow.startingBalance ?? 0) -
              (originalRow.startingBalance ?? 0);
            savedRow.balance = (originalRow.balance ?? 0) + change;
            savedRow.pendingBalance =
              (originalRow.pendingBalance ?? 0) + change;
            revalidator.revalidate();
            history.recordSave(savedRow, originalRow);
            return savedRow;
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
