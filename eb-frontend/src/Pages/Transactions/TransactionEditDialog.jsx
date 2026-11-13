import { useMemo, useState } from "react";
import {
  Autocomplete,
  FormControlLabel,
  Switch,
  TextField,
  createFilterOptions,
} from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { useLoaderData } from "react-router";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import {
  GroupHeader,
  GroupItems,
} from "../../Components/CustomEditCells/AutocompleteGroups";
import { fetchWrapper } from "../../utils/api";
import { equalRow } from "../../utils/common";

const filterVendors = createFilterOptions({ trim: true });
const filterOptions = createFilterOptions();

const toDateTime = (value) =>
  DateTime.isDateTime(value) ? value : DateTime.fromISO(value);

const vendorGroup = (option) => {
  const firstChar = option?.vendorName?.trim()?.[0];
  if (!firstChar) return "Other";
  return /[0-9]/.test(firstChar) ? "0-9" : firstChar.toUpperCase();
};

/**
 * The selected option of an Autocomplete, as an object that stays the same
 * until its ID or name changes. Autocomplete replaces whatever is typed in
 * its field with the selected name whenever `value` is a different object,
 * and the loader's options are new objects after every refresh (a save's, an
 * undo's, another session's change), which wiped a name being typed.
 */
function useStableOption(option, idField, nameField) {
  const id = option?.[idField];
  const name = option?.[nameField];
  return useMemo(
    () => (id == null ? null : { [idField]: id, [nameField]: name }),
    [id, name, idField, nameField],
  );
}

/**
 * Adds or edits one transaction in a full-screen dialog (the grid's list view
 * on a phone has no inline editing). The fields and their rules are the grid
 * cells': envelope and account required, a non-zero amount (formulas work),
 * deleted vendors only on rows that have them, new vendors from "Add".
 *
 * `row` is the transaction to edit, or null for a new one. The dialog saves
 * through `saveRow` (the page's save), updates the grid with `updateRows`,
 * records the undo step and calls `onChange` once (balances). `deleteRow(row)`
 * is the page's own delete.
 */
export default function TransactionEditDialog({
  row,
  apiRef,
  history,
  saveRow,
  deleteRow,
  onChange,
  onClose,
}) {
  const { categories, categoryGroupMap, accounts, vendors, accountMap } =
    useLoaderData();
  const isNew = row === null;
  const [date, setDate] = useState(() =>
    isNew ? DateTime.now() : toDateTime(row.transactionDate),
  );
  const [amount, setAmount] = useState(() =>
    isNew || row.transactionAmt == null ? "" : String(row.transactionAmt),
  );
  const [categoryID, setCategoryID] = useState(row?.categoryID ?? null);
  const [accountID, setAccountID] = useState(row?.accountID ?? null);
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
      category.categoryDeleted !== 1 || category.categoryID === row?.categoryID,
  );
  const accountOptions = accounts.filter(
    (account) =>
      account.endTransactionID === null || account.accountID === row?.accountID,
  );
  const categoryValue = useStableOption(
    categoryOptions.find((option) => option.categoryID === categoryID),
    "categoryID",
    "categoryName",
  );
  const accountValue = useStableOption(
    accountMap[accountID],
    "accountID",
    "accountName",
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
    category: categoryID ? null : "Pick an envelope",
    account: accountID ? null : "Pick an account",
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    const memoChanged = memo !== (row?.transactionMemo ?? "");
    const values = {
      transactionDate: date,
      transactionAmt: amountValue,
      categoryID,
      accountID,
      vendorID,
      // A memo left as it was keeps its null or its text exactly
      transactionMemo: memoChanged ? memo.trim() || null : row?.transactionMemo,
      transactionPending: pending ? 1 : 0,
    };

    if (isNew) {
      const saved = await saveRow({
        ...values,
        newRow: true,
        transactionID: undefined,
      });
      // Same as a saved row in the grid, minus the "new row" tint
      const gridRow = { ...saved, gridRowID: saved.transactionID };
      delete gridRow.newRow;
      apiRef.current.updateRows([gridRow]);
      history.recordSave(gridRow, { newRow: true });
    } else {
      const updated = { ...row, ...values };
      if (equalRow(updated, row)) return;
      const saved = await saveRow(updated);
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, row);
    }
    onChange();
  };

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
    >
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
      <AmountField
        value={amount}
        onChange={setAmount}
        error={showErrors && Boolean(errors.amount)}
        helperText={showErrors ? errors.amount : undefined}
      />
      <Autocomplete
        autoHighlight
        disableClearable
        openOnFocus
        value={categoryValue}
        onChange={(_event, option) => setCategoryID(option.categoryID)}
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
        renderInput={(params) => (
          <TextField
            {...params}
            label="Envelope"
            error={showErrors && Boolean(errors.category)}
            helperText={showErrors ? errors.category : undefined}
          />
        )}
      />
      <Autocomplete
        autoHighlight
        disableClearable
        openOnFocus
        value={accountValue}
        onChange={(_event, option) => setAccountID(option.accountID)}
        options={accountOptions}
        isOptionEqualToValue={(option, value) =>
          option.accountID === value?.accountID
        }
        getOptionLabel={(option) => option.accountName}
        getOptionKey={(option) => option.accountID}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Account"
            error={showErrors && Boolean(errors.account)}
            helperText={showErrors ? errors.account : undefined}
          />
        )}
      />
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
            (option) => typed.toLowerCase() === option.vendorName.toLowerCase(),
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
      <TextField
        label="Memo"
        value={memo}
        onChange={(event) => setMemo(event.target.value)}
        autoComplete="off"
        fullWidth
      />
      <FormControlLabel
        control={
          <Switch
            checked={pending}
            onChange={(event) => setPending(event.target.checked)}
          />
        }
        label="Pending"
      />
    </RowEditDialog>
  );
}
