import { use, useState } from "react";
import {
  Autocomplete,
  FormControlLabel,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  createFilterOptions,
} from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { useRouteLoaderData } from "react-router";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import useStableOption from "../../Hooks/useStableOption";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import {
  GroupHeader,
  GroupItems,
} from "../../Components/CustomEditCells/AutocompleteGroups";
import { fetchWrapper } from "../../utils/api";
import { equalRow, formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { StateContext } from "../../Context";
import {
  deleteTransaction,
  saveTransactionRow,
} from "../../Undo/resources/transaction";
import { correctionText } from "./correctionText";
import {
  ACCOUNT_TRANSFER,
  AVAILABLE_TO_BUDGET,
  BETWEEN,
  RECEIVED,
  SPENT,
  accountMove,
  kindOf,
  lastAccount,
  leftText,
  savedText,
  signedAmount,
  usualEnvelope,
} from "./transactionForm";

const filterVendors = createFilterOptions({ trim: true });
const filterOptions = createFilterOptions();

const toDateTime = (value) =>
  DateTime.isDateTime(value) ? value : DateTime.fromISO(value);

const vendorGroup = (option) => {
  const firstChar = option?.vendorName?.trim()?.[0];
  if (!firstChar) return "Other";
  return /[0-9]/.test(firstChar) ? "0-9" : firstChar.toUpperCase();
};

const AMOUNT_COLOURS = { [SPENT]: "error.light", [RECEIVED]: "success.light" };

// An account picker: one for a purchase, two for a move between accounts
function AccountField({ label, options, value, onChange, error }) {
  const selected = useStableOption(
    options.find((option) => option.accountID === value),
    "accountID",
    "accountName",
  );
  return (
    <Autocomplete
      autoHighlight
      disableClearable
      openOnFocus
      value={selected}
      onChange={(_event, option) => onChange(option.accountID)}
      options={options}
      isOptionEqualToValue={(option, current) =>
        option.accountID === current?.accountID
      }
      getOptionLabel={(option) => option.accountName}
      getOptionKey={(option) => option.accountID}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          error={Boolean(error)}
          helperText={error || undefined}
        />
      )}
    />
  );
}

/**
 * Adds or edits one transaction in a dialog (the grid's list view on a phone
 * has no inline editing, and the Dashboard has no transactions grid). It asks
 * what happened, not for a sign: money spent, received, or (a new one only)
 * moved between the user's own accounts, which saves the two transactions
 * that takes. The other rules are the grid cells': envelope and account
 * required, a non-zero amount (formulas work), deleted vendors only on rows
 * that have them, new vendors from "Add".
 *
 * - `row`: the transaction to edit, or null for a new one
 * - `lookups`: the Transactions loader's data (accounts, categories, vendors, ...)
 * - `transactions`: every transaction, for what a new one starts with: the last
 *   account, and the envelope a vendor's purchases usually come out of
 * - `onAdded(rows)`: shows the saved new rows and records them for undo
 * - `apiRef`, `history` and `deleteRow(row)`, to edit: the grid that has the
 *   row, its undo history and the page's own delete
 * - `onChange()`: runs once after a save (balances)
 */
export default function TransactionEditDialog({
  row,
  lookups,
  transactions,
  apiRef,
  history,
  deleteRow,
  onAdded,
  onChange,
  onClose,
}) {
  // Re-renders when privacy mode flips: it shows balances
  usePrivacyMode();
  const { setSnackbar } = use(StateContext);
  const { categories, categoryGroupMap, accounts, vendors } = lookups;
  const { categoryBalances } = useRouteLoaderData("sidebar");
  const isNew = row === null;
  const accountOptions = accounts.filter(
    (account) =>
      account.endTransactionID === null || account.accountID === row?.accountID,
  );
  const [kind, setKind] = useState(() => kindOf(row));
  const isBetween = kind === BETWEEN;
  const [date, setDate] = useState(() =>
    isNew ? DateTime.now() : toDateTime(row.transactionDate),
  );
  const [amount, setAmount] = useState(() =>
    isNew || row.transactionAmt == null
      ? ""
      : String(Math.abs(row.transactionAmt)),
  );
  // The envelope picked by hand; until then a new transaction has a suggested one
  const [pickedCategoryID, setPickedCategoryID] = useState(
    row?.categoryID ?? null,
  );
  const [accountID, setAccountID] = useState(() =>
    isNew ? lastAccount(transactions, accountOptions) : row.accountID,
  );
  const [toAccountID, setToAccountID] = useState(null);
  const [vendorID, setVendorID] = useState(row?.vendorID ?? null);
  const [memo, setMemo] = useState(row?.transactionMemo ?? "");
  const [pending, setPending] = useState(row?.transactionPending === 1);
  // Vendors created from the "Add" option, until the loader brings them
  const [addedVendors, setAddedVendors] = useState([]);
  const [showErrors, setShowErrors] = useState(false);

  const allVendors = [
    ...vendors,
    ...addedVendors.filter(
      (added) => !vendors.some((vendor) => vendor.vendorID === added.vendorID),
    ),
  ];
  const vendorOptions = allVendors.filter(
    (vendor) => !vendor.vendorDeleted || vendor.vendorID === row?.vendorID,
  );
  const categoryOptions = categories.filter(
    (category) =>
      category.categoryID === row?.categoryID ||
      (category.categoryDeleted !== 1 &&
        // A new one says "Between accounts" instead
        !(isNew && category.categoryID === ACCOUNT_TRANSFER)),
  );
  const usualCategoryID =
    isNew && kind === SPENT ? usualEnvelope(transactions, vendorID) : null;
  const suggestedCategoryID =
    isNew && kind === RECEIVED ? AVAILABLE_TO_BUDGET : usualCategoryID;
  const categoryID =
    pickedCategoryID ??
    // Not one that was deleted since
    categoryOptions.find((option) => option.categoryID === suggestedCategoryID)
      ?.categoryID ??
    null;
  const accountName = (id) =>
    accounts.find((account) => account.accountID === id)?.accountName;
  const balanceOf = (id) =>
    categoryBalances.find((balance) => balance.categoryID === id)?.Balance;
  const categoryValue = useStableOption(
    categoryOptions.find((option) => option.categoryID === categoryID),
    "categoryID",
    "categoryName",
  );
  const vendorValue = useStableOption(
    allVendors.find((vendor) => vendor.vendorID === vendorID),
    "vendorID",
    "vendorName",
  );
  const amountValue = parseAmount(amount);
  const errors = {
    date: date?.isValid ? null : "Pick a date",
    amount:
      Number.isNaN(amountValue) || amountValue === 0
        ? "Enter an amount that is not 0"
        : null,
    category: categoryID || isBetween ? null : "Pick an envelope",
    account: accountID ? null : "Pick an account",
    toAccount:
      !isBetween || (toAccountID && toAccountID !== accountID)
        ? null
        : toAccountID
          ? "Pick a different account"
          : "Pick an account",
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const handleAmountChange = (text) => {
    // A typed minus is how the table takes money spent
    if (isNew && text.startsWith("-")) {
      if (kind === RECEIVED) setKind(SPENT);
      setAmount(text.slice(1));
    } else setAmount(text);
  };

  const saveNew = async (rows, onCorrected) => {
    const saved = [];
    try {
      for (const newRow of rows)
        saved.push(await saveTransactionRow(newRow, onCorrected));
    } catch (error) {
      // Don't leave money taken from one account and not in the other
      await Promise.all(saved.map(deleteTransaction)).catch(() => {});
      throw error;
    }
    // Same as rows added and saved in the grid: `newRow: false` keeps the
    // green "new row" tint
    onAdded(
      saved.map((one) => ({
        ...one,
        gridRowID: one.transactionID,
        newRow: false,
      })),
    );
  };

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    // A memo left as it was keeps its null or its text exactly
    const memoChanged = memo !== (row?.transactionMemo ?? "");
    const newMemo = memoChanged ? memo.trim() || null : row?.transactionMemo;
    const values = {
      transactionDate: date,
      transactionAmt: signedAmount(kind, amountValue),
      categoryID,
      accountID,
      vendorID,
      transactionMemo: newMemo,
      transactionPending: pending ? 1 : 0,
    };
    // An old transaction corrects the starting balance: say so, since the
    // account's balance then doesn't move
    const corrections = [];
    const onCorrected = (some) => corrections.push(...some);

    let message;
    if (isBetween) {
      await saveNew(
        accountMove({
          from: accountID,
          to: toAccountID,
          amount: amountValue,
          date,
          memo: newMemo,
        }),
        onCorrected,
      );
      message = `Saved. ${formatMoney(amountValue)} moved from ${accountName(accountID)} to ${accountName(toAccountID)}.`;
    } else if (isNew) {
      await saveNew([{ ...values, newRow: true }], onCorrected);
      message = savedText({
        envelope: categoryValue.categoryName,
        balance: balanceOf(categoryID),
        amount: values.transactionAmt,
      });
    } else {
      const updated = { ...row, ...values };
      if (equalRow(updated, row)) return;
      const saved = await saveTransactionRow(updated, onCorrected);
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, row);
    }
    if (corrections.length > 0)
      setSnackbar({ children: correctionText(corrections), severity: "info" });
    else if (message) setSnackbar({ children: message, severity: "success" });
    onChange();
  };

  const balance = categoryID ? balanceOf(categoryID) : undefined;
  const isUsual = !pickedCategoryID && categoryID && kind === SPENT;
  const envelopeHint = [
    balance !== undefined && leftText(balance),
    isUsual && `Usual for ${vendorValue?.vendorName}`,
  ]
    .filter(Boolean)
    .join(" · ");

  const handleDelete = async () => {
    await deleteRow(row);
  };

  return (
    <RowEditDialog
      title={isNew ? "Add transaction" : "Edit transaction"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={isNew ? undefined : handleDelete}
      deleteLabel="Delete transaction"
      apiRef={apiRef}
      gridRow={row}
    >
      <ToggleButtonGroup
        exclusive
        fullWidth
        color="primary"
        aria-label="What happened"
        value={kind}
        sx={{ "& .MuiToggleButton-root": { textTransform: "none" } }}
        // Null when the chosen one is pressed again
        onChange={(_event, next) => next && setKind(next)}
      >
        <ToggleButton value={SPENT}>Spent</ToggleButton>
        <ToggleButton value={RECEIVED}>Received</ToggleButton>
        {isNew && accountOptions.length > 1 && (
          <ToggleButton value={BETWEEN}>Between accounts</ToggleButton>
        )}
      </ToggleButtonGroup>
      <AmountField
        value={amount}
        onChange={handleAmountChange}
        unsigned
        colour={AMOUNT_COLOURS[kind]}
        autoFocus={isNew}
        error={showErrors && Boolean(errors.amount)}
        helperText={showErrors ? errors.amount : undefined}
      />
      {!isBetween && (
        <>
          <Autocomplete
            autoHighlight
            // Not freeSolo: new vendors come from the "Add" option
            value={vendorValue}
            onChange={async (_event, option) => {
              if (!option) {
                setVendorID(null);
                return;
              }
              if (option.inputValue) {
                const vendorName = option.inputValue.trim();
                const { insertId } = await fetchWrapper({
                  method: "POST",
                  url: "vendor",
                  body: { vendorName },
                });
                setAddedVendors((current) => [
                  ...current,
                  { vendorID: insertId, vendorName, vendorDeleted: 0 },
                ]);
                setVendorID(insertId);
                return;
              }
              setVendorID(option.vendorID);
            }}
            options={vendorOptions}
            isOptionEqualToValue={(option, value) =>
              option.vendorID === value?.vendorID
            }
            groupBy={vendorGroup}
            getOptionKey={(option) => option.vendorID}
            getOptionLabel={(option) => option.inputValue || option.vendorName}
            renderOption={(props, option) => {
              const { key, ...optionProps } = props;
              return (
                <li key={key} {...optionProps}>
                  {option.vendorName}
                </li>
              );
            }}
            renderGroup={(params) => (
              <li key={params.key}>
                <GroupHeader>{params.group}</GroupHeader>
                <GroupItems>{params.children}</GroupItems>
              </li>
            )}
            filterOptions={(options, params) => {
              const filtered = filterVendors(options, params);
              const typed = params.inputValue.trim();
              const isExisting = options.some(
                (option) =>
                  typed.toLowerCase() === option.vendorName.toLowerCase(),
              );
              if (typed !== "" && !isExisting)
                filtered.push({
                  inputValue: params.inputValue,
                  vendorName: `Add "${typed}"`,
                });
              return filtered;
            }}
            renderInput={(params) => <TextField {...params} label="Vendor" />}
          />
          <Autocomplete
            autoHighlight
            disableClearable
            openOnFocus
            value={categoryValue}
            onChange={(_event, option) =>
              setPickedCategoryID(option.categoryID)
            }
            options={categoryOptions}
            isOptionEqualToValue={(option, value) =>
              option.categoryID === value?.categoryID
            }
            groupBy={(option) => option.catGroupID}
            getOptionLabel={(option) => option.categoryName}
            getOptionKey={(option) => option.categoryID}
            filterOptions={filterOptions}
            renderGroup={(params) => (
              <li key={params.key}>
                <GroupHeader>
                  {categoryGroupMap[params.group]?.catGroupName}
                </GroupHeader>
                <GroupItems>{params.children}</GroupItems>
              </li>
            )}
            renderOption={(props, option) => {
              const { key, ...optionProps } = props;
              const balance = balanceOf(option.categoryID);
              return (
                <li key={key} {...optionProps}>
                  <Typography noWrap sx={{ flexGrow: 1, minWidth: 0 }}>
                    {option.categoryName}
                  </Typography>
                  {balance !== undefined && (
                    <Typography
                      variant="body2"
                      sx={{
                        flexShrink: 0,
                        ml: 1,
                        color: getCurrencyColour(balance),
                      }}
                    >
                      {leftText(balance)}
                    </Typography>
                  )}
                </li>
              );
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Envelope"
                error={showErrors && Boolean(errors.category)}
                helperText={
                  (showErrors && errors.category) || envelopeHint || undefined
                }
              />
            )}
          />
        </>
      )}
      <AccountField
        label={isBetween ? "From" : "Account"}
        options={accountOptions}
        value={accountID}
        onChange={setAccountID}
        error={showErrors && errors.account}
      />
      {isBetween && (
        <AccountField
          label="To"
          options={accountOptions}
          value={toAccountID}
          onChange={setToAccountID}
          error={showErrors && errors.toAccount}
        />
      )}
      <DatePicker
        label="Date"
        value={date}
        onChange={setDate}
        slotProps={{
          textField: {
            fullWidth: true,
            error: showErrors && Boolean(errors.date),
            helperText: showErrors ? errors.date : undefined,
          },
        }}
      />
      <TextField
        label="Memo"
        value={memo}
        onChange={(event) => setMemo(event.target.value)}
        autoComplete="off"
        fullWidth
      />
      {!isBetween && (
        <FormControlLabel
          control={
            <Switch
              checked={pending}
              onChange={(event) => setPending(event.target.checked)}
            />
          }
          label="Pending"
        />
      )}
    </RowEditDialog>
  );
}
