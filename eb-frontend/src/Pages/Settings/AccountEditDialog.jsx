import { useState } from "react";
import {
  Button,
  FormControlLabel,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import { startingBalanceError } from "./accountRows";

// A blank balance clears the saved one; with none saved there is nothing to
// send
const blankBalance = (row) => (row?.startingBalance == null ? undefined : null);

/**
 * Adds or edits an account on Settings > Accounts in a full-screen dialog
 * (list view on a phone). `row` is the account's grid row, or null for a new
 * one. Only a new account can be marked as an investment account; a budget
 * account and a new investment account have a starting balance (the
 * latter's becomes a Deposit). `onSave(values)` saves (`values` has
 * `accountName`, `accountHidden`, `investment` and, for a budget account,
 * `startingBalance`), `onDelete(row)` deletes, `onLink(row)` opens the Net
 * Worth link and `onFunding(row)` the funding envelope of a saved investment
 * account.
 */
export default function AccountEditDialog({
  row,
  apiRef,
  onSave,
  onDelete,
  onLink,
  onFunding,
  onClose,
}) {
  const isNew = row === null;
  const [name, setName] = useState(row?.accountName ?? "");
  const [investment, setInvestment] = useState(Boolean(row?.investment));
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
      investment,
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
      <FormControlLabel
        control={
          <Switch
            checked={investment}
            disabled={!isNew}
            onChange={(event) => setInvestment(event.target.checked)}
          />
        }
        label="Investment account"
      />
      {!isNew && (
        <Typography variant="body2" sx={{ color: "text.secondary", mt: -1.5 }}>
          An account&rsquo;s kind can&rsquo;t change once it has history.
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
      {row?.investment && (
        <Button type="button" variant="outlined" onClick={() => onLink(row)}>
          Net Worth link
        </Button>
      )}
      {row?.investment && (
        <Button type="button" variant="outlined" onClick={() => onFunding(row)}>
          Funding envelope
        </Button>
      )}
    </RowEditDialog>
  );
}
