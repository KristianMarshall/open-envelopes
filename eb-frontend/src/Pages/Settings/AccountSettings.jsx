// Settings > Accounts: budget accounts (table `account`), loans (table `loan`)
// and investment accounts (table `portfolioAccount`) in one grid; see
// accountRows.js for the rows. The Type is set on a new row and decides which
// kind Add creates; Loan opens the loan dialog instead. Phones get list view:
// cards, and a full-screen dialog.
import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { use, useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Tooltip,
} from "@mui/material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import {
  GridActionsCell,
  GridActionsCellItem,
  GridEditSingleSelectCell,
  Toolbar,
  useGridApiRef,
} from "#mui-x/dataGrid";
import {
  Add,
  Delete,
  Edit,
  Link as LinkIcon,
  Savings,
} from "@mui/icons-material";
import { currencyColumn, MoneyCell } from "../../Components/CustomColumns";
import { NameEditCell } from "../../Components/CustomEditCells";
import LoanDialog from "../../Components/LoanDialog";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import { accountBody, removeAccount } from "../../Undo/resources/account";
import {
  investmentBody,
  removeInvestment,
} from "../../Undo/resources/portfolioAccount";
import useUndoGrid from "../../Undo/useUndoGrid";
import { StateContext } from "../../Context";
import { afterDialogCloses } from "../../Hooks/useBackCloses";
import useSSEvents from "../../Hooks/useSSEvents";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import { accountListViewColumn } from "./accountListViewColumn";
import AccountEditDialog from "./AccountEditDialog";
import FundingEnvelopeDialog from "./FundingEnvelopeDialog";
import NetWorthLinkDialog from "./NetWorthLinkDialog";
import {
  ACCOUNT_TYPES,
  accountGridRows,
  accountTypeLabel,
  toGridAccount,
  toGridInvestment,
  toGridLoan,
  startingBalanceError,
} from "./accountRows";
import { SETTINGS_TABLE_WIDTH } from "./settingsTableWidth";

const getRowId = (row) => row.gridRowID;
const isNewRow = (row) => Boolean(row.newRow);

// Another session's undo brought a deleted account back: its event holds only
// the cleared end, so the full row comes from the server
async function fetchAccountRow(accountID) {
  const accounts = await fetchWrapper({ url: "account/settings" });
  const account = accounts.find((row) => row.accountID === accountID);
  return account && toGridAccount(account);
}

async function fetchInvestmentRow(portfolioAccountID) {
  const accounts = await fetchWrapper({ url: "portfolio/accounts" });
  const account = accounts.find(
    (row) => row.portfolioAccountID === portfolioAccountID,
  );
  return account && toGridInvestment(account);
}

function TableToolbar({ addAccount, isListView }) {
  return (
    <Toolbar
      sx={{
        justifyContent: "flex-end",
        gap: 2,
        ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }),
      }}
    >
      <ToolbarActionButton
        label="Add Account"
        tour="add-account"
        Icon={Add}
        onClick={addAccount}
      />
    </Toolbar>
  );
}

// The type of an account is only chosen when it is added
const TYPE_TOOLTIP = "An account's type can't change once it has history.";

const STARTING_BALANCE_TOOLTIP =
  "An investment account's starting balance is a Deposit; edit it in the Portfolio.";

// A row button with a tooltip saying what it does (its icon alone doesn't).
// GridActionsCell passes its focus and click props to each child, and this
// hands them on, so it takes the child with suppressChildrenValidation. The
// tooltip describes the button and its label stays its name
function ActionWithTooltip({ title, ...props }) {
  return (
    <Tooltip title={title} describeChild>
      <GridActionsCellItem {...props} />
    </Tooltip>
  );
}

const isInvestment = (row) => row.accountType === "investment";

// A saved account's type can't change, a saved investment account's starting
// balance is a Deposit, and a loan has its own dialog. (MUI reads this from the
// grid, not a column.)
const isCellEditable = ({ row, field }) => {
  if (row.loan) return false;
  if (field === "accountType") return Boolean(row.newRow);
  if (field === "startingBalance")
    return !isInvestment(row) || Boolean(row.newRow);
  return true;
};

export function AccountSettings() {
  const {
    accounts: loadedAccounts = [],
    loans = [],
    investmentAccounts: loadedInvestments = [],
    netWorthItems = [],
    categories = [],
  } = useLoaderData();
  // The grid takes its rows from the loader once and keeps them current
  // itself. Rows that follow every loader refresh would let a refresh that
  // started before an undo land after it with older data, which makes the
  // grid drop its undo history.
  const [rows] = useState(() =>
    accountGridRows(loadedAccounts, loans, loadedInvestments),
  );
  const apiRef = useGridApiRef();
  // Loans aren't edited in the grid, so their rows do follow the loader
  useEffect(() => {
    const kept = new Set(loans.map((loan) => toGridLoan(loan).gridRowID));
    const gone = apiRef.current
      .getAllRowIds()
      .filter((id) => apiRef.current.getRow(id)?.loan && !kept.has(id));
    apiRef.current.updateRows([
      ...gone.map((gridRowID) => ({ gridRowID, _action: "delete" })),
      ...loans.map(toGridLoan),
    ]);
  }, [apiRef, loans]);
  // An account that transactions use is only ended when deleted, not removed
  useSSEvents(apiRef, "account", "accountID", {
    isRemoved: (data) => Boolean(data.endTransactionID),
    fetchRow: fetchAccountRow,
    toRow: toGridAccount,
  });
  useSSEvents(apiRef, "portfolioAccount", "portfolioAccountID", {
    isRemoved: (data) => Boolean(data.portfolioAccountDeleted),
    fetchRow: fetchInvestmentRow,
    toRow: toGridInvestment,
  });
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // Undo and redo (the top bar): edits, added accounts and deleted accounts
  const accountHistory = useUndoGrid("account", apiRef, { getRowId, isNewRow });
  const investmentHistory = useUndoGrid("portfolioAccount", apiRef, {
    getRowId,
    isNewRow,
  });
  const historyFor = (row) =>
    isInvestment(row) ? investmentHistory : accountHistory;
  const nextNewRowRef = useRef(0);
  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();
  // The phone's account dialog (undefined closed, null new, else the row) and
  // the Net Worth link dialog's row
  const [dialogRow, setDialogRow] = useState();
  const [linkRow, setLinkRow] = useState();
  const [fundingRow, setFundingRow] = useState();
  // The loan dialog: `{ loan }` to change one, `{ name }` to set one up
  const [loanDialog, setLoanDialog] = useState();
  const openRow = (row) =>
    row.loan ? setLoanDialog({ loan: row.loan }) : setDialogRow(row);
  const { isListView, gridProps: listViewProps } = useListView(
    accountListViewColumn,
    {
      onRowClick: (params) => openRow(params.row),
      onCellKeyDown: (params, event) => {
        if (event.key === "Enter") openRow(params.row);
      },
    },
  );
  const linkableItems = netWorthItems.filter(
    (item) => item.netWorthCatType === "asset" && !item.netWorthCatDeleted,
  );
  // The liabilities that can be set up as a loan
  const loanItems = netWorthItems.filter(
    (item) =>
      item.netWorthCatType === "liability" &&
      !item.netWorthCatDeleted &&
      !loans.some((loan) => loan.netWorthCatID === item.netWorthCatID),
  );
  // The envelopes an account can be funded by: the user's own (the built-in
  // ones are in group 1), not deleted and not funding another account
  const fundingChoices = categories.filter(
    (category) =>
      category.catGroupID !== 1 &&
      !category.categoryDeleted &&
      !loadedInvestments.some(
        (account) => account.fundingCategoryID === category.categoryID,
      ),
  );
  const netWorthName = (row) =>
    netWorthItems.find((item) => item.netWorthCatID === row.netWorthCatID)
      ?.netWorthCatName;

  const handleClose = () => {
    setSelectedRow(null);
    setOpenDeleteDialog(false);
  };

  function newAccountRow(values) {
    return {
      gridRowID: `new-${nextNewRowRef.current++}`,
      accountName: "",
      accountHidden: false,
      accountType: "everyday",
      newRow: true,
      ...values,
    };
  }

  function addAccount() {
    if (isListView) {
      setDialogRow(null);
      return;
    }
    const newRow = newAccountRow();
    apiRef.current.updateRows([newRow]);
    apiRef.current.startRowEditMode({
      id: newRow.gridRowID,
      fieldToFocus: "accountName",
    });
  }

  // A new row whose type becomes Loan gives way to the loan dialog
  function startLoan(gridRowID) {
    const { accountName } = apiRef.current.getRowWithUpdatedValues(
      gridRowID,
      "accountName",
    );
    apiRef.current.stopRowEditMode({ id: gridRowID, ignoreModifications: true });
    apiRef.current.updateRows([{ gridRowID, _action: "delete" }]);
    setLoanDialog({ name: accountName });
  }

  async function saveBudgetAccount(row, originalRow) {
    const response = await fetchWrapper({
      method: row.newRow ? "POST" : "PATCH",
      url: "account",
      body: accountBody(row),
    });
    const saved = { ...row };
    if (response.startTransactionID !== undefined)
      saved.startTransactionID = response.startTransactionID;
    if (row.newRow) {
      saved.newRow = false;
      saved.accountID = response.insertId;
      saved.gridRowID = `account-${response.insertId}`;
    }
    // Keep the balances (the delete warning reads them) current
    const change =
      (saved.startingBalance ?? 0) - (originalRow.startingBalance ?? 0);
    saved.balance = (originalRow.balance ?? 0) + change;
    saved.pendingBalance = (originalRow.pendingBalance ?? 0) + change;
    return saved;
  }

  async function saveInvestmentAccount(row) {
    const response = await fetchWrapper({
      method: row.newRow ? "POST" : "PATCH",
      url: "portfolio/accounts",
      // A new account's starting balance becomes a Deposit dated today
      body: row.newRow
        ? {
            ...investmentBody(row),
            startingBalance: row.startingBalance || undefined,
            today: DateTime.now().toISODate(),
          }
        : investmentBody(row),
    });
    // The balance is a Deposit now, not a field of the account
    const saved = { ...row, startingBalance: undefined };
    if (row.newRow) {
      saved.newRow = false;
      saved.portfolioAccountID = response.insertId;
      saved.gridRowID = `investment-${response.insertId}`;
      saved.netWorthCatID = null;
      saved.fundingCategoryID = null;
    }
    return saved;
  }

  // Saves a row of either kind, for the grid's edits and the phone's dialog.
  // A new row is replaced by the saved one, which has its real ID.
  async function saveRow(row, originalRow) {
    const saved = isInvestment(row)
      ? await saveInvestmentAccount(row)
      : await saveBudgetAccount(row, originalRow);
    if (row.newRow) {
      if (apiRef.current.getRow(row.gridRowID))
        apiRef.current.updateRows([
          { gridRowID: row.gridRowID, _action: "delete" },
        ]);
      // The grid keeps its own rows, so add the saved row under its new ID
      apiRef.current.updateRows([{ ...saved }]);
    }
    revalidator.revalidate();
    historyFor(saved).recordSave(saved, originalRow);
    return saved;
  }

  async function saveFromDialog(values) {
    const original = dialogRow ?? newAccountRow();
    const updated = { ...original, ...values };
    if (JSON.stringify(updated) === JSON.stringify(original)) return;
    const saved = await saveRow(updated, original);
    // A new row is already in the grid; an edited one is updated here
    if (!original.newRow) apiRef.current.updateRows([saved]);
  }

  async function deleteAccount(row, confirmed) {
    // Deleting an account takes its balance out of Available to Budget
    if (!isInvestment(row) && row.pendingBalance && !confirmed) {
      setSelectedRow(row);
      setOpenDeleteDialog(true);
      return;
    }

    try {
      if (!row.newRow)
        await (isInvestment(row) ? removeInvestment(row) : removeAccount(row));
      historyFor(row).recordDelete(row);
      apiRef.current.updateRows([
        { gridRowID: row.gridRowID, _action: "delete" },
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
      // Fills the table, which has Settings' shared width
      // (settingsTableWidth.js)
      flex: 1,
      minWidth: 150,
      editable: true,
      sortable: false,
      // A new account's name is selected, so typing replaces it
      renderEditCell: (params) => <NameEditCell {...params} />,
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
      // A new investment account's becomes a Deposit; a saved one has none
      // here (the deposit is edited in the Portfolio)
      renderCell: (params) =>
        isInvestment(params.row) && !params.row.newRow ? (
          <Tooltip title={STARTING_BALANCE_TOOLTIP}>
            <Box sx={{ width: "100%", height: "100%" }} />
          </Tooltip>
        ) : (
          <MoneyCell {...params} />
        ),
      preProcessEditCellProps: (params) => {
        // A CSV import can start a card below zero; typing one stays refused
        const { value } = params.props;
        const errorText =
          value && value !== params.row.startingBalance
            ? startingBalanceError(parseFloat(value))
            : undefined;
        return { ...params.props, error: Boolean(errorText), errorText };
      },
    },
    // After the starting balance: name, Tab, amount is how most accounts go in
    {
      field: "accountType",
      headerName: "Type",
      type: "singleSelect",
      valueOptions: ACCOUNT_TYPES,
      sortable: false,
      width: 135,
      // The header's tooltip: when to pick which
      description: ACCOUNT_TYPES.map((type) => `${type.label}: ${type.say}`).join(". "),
      editable: true,
      // Read-only once saved, with a reason
      renderCell: ({ row, value }) => (
        <Tooltip
          describeChild
          title={row.newRow || row.loan ? "" : TYPE_TOOLTIP}
        >
          <span>{accountTypeLabel(value)}</span>
        </Tooltip>
      ),
      renderEditCell: (params) => (
        <GridEditSingleSelectCell
          {...params}
          // Once the cell has taken the value: it can't after its row is gone
          onValueChange={(_event, value) => {
            if (value === "loan") setTimeout(() => startLoan(params.id));
          }}
        />
      ),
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
      field: "netWorthName",
      headerName: "Net Worth",
      type: "string",
      sortable: false,
      width: 150,
      valueGetter: (_value, row) => netWorthName(row),
    },
    {
      field: "Actions",
      type: "actions",
      width: 135,
      renderCell: (params) => (
        <GridActionsCell {...params} suppressChildrenValidation>
          {isInvestment(params.row) && !params.row.newRow && (
            <ActionWithTooltip
              title="Net Worth link: show this account's value on Net Worth"
              icon={<LinkIcon />}
              label="Net Worth link"
              onClick={() => setLinkRow(params.row)}
            />
          )}
          {isInvestment(params.row) && !params.row.newRow && (
            <ActionWithTooltip
              title="Funding envelope: the budget envelope this account's deposits come from"
              icon={<Savings />}
              label="Funding envelope"
              onClick={() => setFundingRow(params.row)}
            />
          )}
          {params.row.loan ? (
            <ActionWithTooltip
              title="Edit loan"
              icon={<Edit />}
              label="Edit loan"
              onClick={() => setLoanDialog({ loan: params.row.loan })}
            />
          ) : (
            <ActionWithTooltip
              title="Delete"
              icon={<Delete />}
              label="Delete"
              onClick={() => {
                deleteAccount(params.row);
              }}
            />
          )}
        </GridActionsCell>
      ),
    },
  ];

  return (
    <>
      <StripedDataGrid
        layoutId="accounts"
        width={SETTINGS_TABLE_WIDTH}
        isCellEditable={isCellEditable}
        apiRef={apiRef}
        rows={rows}
        columns={columns}
        getRowId={getRowId}
        editMode="row"
        autoPageSize
        disableRowSelectionOnClick
        onCellDoubleClick={({ row }) => row.loan && openRow(row)}
        showToolbar
        slots={{ toolbar: TableToolbar }}
        slotProps={{
          toolbar: { addAccount, isListView },
          // The getting-started tour points at the table (tours.js)
          root: { "data-tour": "accounts-table" },
        }}
        {...listViewProps}
        processRowUpdate={async (updatedRow, originalRow) => {
          if (JSON.stringify(updatedRow) === JSON.stringify(originalRow))
            return originalRow;
          return saveRow(updatedRow, originalRow);
        }}
      />
      {dialogRow !== undefined && (
        <AccountEditDialog
          apiRef={apiRef}
          row={dialogRow}
          onSave={saveFromDialog}
          onDelete={(row) => deleteAccount(row)}
          onLink={setLinkRow}
          onFunding={setFundingRow}
          onLoan={(name) => {
            afterDialogCloses(() => setLoanDialog({ name }));
            setDialogRow(undefined);
          }}
          onClose={() => setDialogRow(undefined)}
        />
      )}
      {loanDialog && (
        <LoanDialog
          {...loanDialog}
          items={loanItems}
          onSaved={() => revalidator.revalidate()}
          onClose={() => setLoanDialog(undefined)}
        />
      )}
      {linkRow && (
        <NetWorthLinkDialog
          account={linkRow}
          items={linkableItems}
          close={() => setLinkRow(undefined)}
          saved={(netWorthCatID) => {
            apiRef.current.updateRows([
              { gridRowID: linkRow.gridRowID, netWorthCatID },
            ]);
            setLinkRow(undefined);
            revalidator.revalidate();
          }}
        />
      )}
      {fundingRow && (
        <FundingEnvelopeDialog
          account={fundingRow}
          envelopes={fundingChoices}
          linkedName={
            categories.find(
              (category) => category.categoryID === fundingRow.fundingCategoryID,
            )?.categoryName
          }
          close={() => setFundingRow(undefined)}
          saved={(fundingCategoryID) => {
            apiRef.current.updateRows([
              { gridRowID: fundingRow.gridRowID, fundingCategoryID },
            ]);
            setFundingRow(undefined);
            revalidator.revalidate();
          }}
        />
      )}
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
