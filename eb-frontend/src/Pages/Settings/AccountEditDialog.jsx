import { useState } from "react";
import {
  Button,
  FormControlLabel,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import {
  ACCOUNT_TYPES,
  accountTypeLabel,
  startingBalanceError,
} from "./accountRows";

// A blank balance clears the saved one; with none saved there is nothing to
// send
const blankBalance = (row) => (row?.startingBalance == null ? undefined : null);

/**
 * Adds or edits an account on Settings > Accounts in a full-screen dialog
 * (list view on a phone). `row` is the account's grid row, or null for a new
 * one. Only a new account's type can be chosen; a budget account and a new
 * investment account have a starting balance (the latter's becomes a
 * Deposit). `onSave(values)` saves (`values` has `accountName`,
 * `accountHidden`, `accountType` and, for a budget account,
 * `startingBalance`), `onDelete(row)` deletes, `onLink(row)` opens the Net
 * Worth link and `onFunding(row)` the funding envelope of a saved investment
 * account. Choosing Loan calls `onLoan(name)`, which opens the loan's own
 * dialog instead of this one.
 */
export default function AccountEditDialog({
  row,
  apiRef,
  onSave,
  onDelete,
  onLink,
  onFunding,
  onLoan,
  onClose,
}) {
  const isNew = row === null;
  const [name, setName] = useState(row?.accountName ?? "");
  const [accountType, setAccountType] = useState(row?.accountType ?? "everyday");
  const investment = accountType === "investment";
  const [hidden, setHidden] = useState(Boolean(row?.accountHidden));
  const savedBalance =
    row?.startingBalance == null ? "" : String(row.startingBalance);
  const [balance, setBalance] = useState(savedBalance);
  const [showErrors, setShowErrors] = useState(false);

  // A saved investment account has none: its starting balance is a Deposit
  const showBalance = !investment || isNew;
  // A CSV import can start a card below zero; typing one stays refused
  const balanceError =
    showBalance && balance.trim() !== "" && balance !== savedBalance
      ? startingBalanceError(parseAmount(balance))
      : undefined;
  const nameError = name.trim() === "" ? "Enter a name" : undefined;

  const handleSave = async () => {
    if (nameError || balanceError) {
      setShowErrors(true);
      return false;
    }
    await onSave({
      accountName: name.trim(),
      accountHidden: hidden,
      accountType,
      startingBalance:
        !showBalance || !parseAmount(balance)
          ? blankBalance(row)
          : parseAmount(balance),
    });
  };

  return (
    <RowEditDialog
      title={isNew ? "Add account" : "Edit account"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={isNew ? undefined : () => onDelete(row)}
      deleteLabel="Delete account"
      apiRef={apiRef}
      gridRow={row}
    >
      <TextField
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoComplete="off"
        fullWidth
        error={showErrors && Boolean(nameError)}
        helperText={showErrors ? nameError : undefined}
      />
      {isNew ? (
        <TypeChoice
          value={accountType}
          onChange={(type) =>
            type === "loan" ? onLoan(name) : setAccountType(type)
          }
        />
      ) : (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {accountTypeLabel(accountType)} account. The type can&rsquo;t change
          once it has history.
        </Typography>
      )}
      {showBalance && (
        <AmountField
          label={
            investment
              ? "Starting balance (deposited today)"
              : "Starting balance"
          }
          value={balance}
          onChange={setBalance}
          error={showErrors && Boolean(balanceError)}
          helperText={showErrors ? balanceError : undefined}
        />
      )}
      <FormControlLabel
        control={
          <Switch
            checked={hidden}
            onChange={(event) => setHidden(event.target.checked)}
          />
        }
        label="Hidden"
      />
      {!isNew && investment && (
        <Button type="button" variant="outlined" onClick={() => onLink(row)}>
          Net Worth link
        </Button>
      )}
      {!isNew && investment && (
        <Button type="button" variant="outlined" onClick={() => onFunding(row)}>
          Funding envelope
        </Button>
      )}
    </RowEditDialog>
  );
}

/** The account's type, each with when to pick it */
function TypeChoice({ value, onChange }) {
  return (
    <ToggleButtonGroup
      exclusive
      orientation="vertical"
      color="primary"
      value={value}
      aria-label="Type"
      // Pressing the selected type again would deselect it
      onChange={(_event, type) => type && onChange(type)}
    >
      {ACCOUNT_TYPES.map((type) => (
        <ToggleButton
          key={type.value}
          value={type.value}
          sx={{
            display: "block",
            textAlign: "left",
            textTransform: "none",
            px: 2,
          }}
        >
          <Typography component="span" sx={{ display: "block", fontWeight: 500 }}>
            {type.label}
          </Typography>
          <Typography
            component="span"
            variant="body2"
            sx={{ display: "block", color: "text.secondary" }}
          >
            {type.say}
          </Typography>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
