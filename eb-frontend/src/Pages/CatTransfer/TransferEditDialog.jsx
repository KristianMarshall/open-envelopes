import { useState } from "react";
import {
  Autocomplete,
  FormControlLabel,
  Switch,
  TextField,
} from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { useLoaderData } from "react-router";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import useStableOption from "../../Hooks/useStableOption";
import { parseAmount } from "../../utils/amount";
import {
  GroupHeader,
  GroupItems,
} from "../../Components/CustomEditCells/AutocompleteGroups";
import { equalRow } from "../../utils/common";

const AVAILABLE_TO_BUDGET = 1;

const toDateTime = (value) =>
  DateTime.isDateTime(value) ? value : DateTime.fromISO(value);

// One of the dialog's two envelope pickers
function EnvelopeField({ label, value, onChange, options, error }) {
  const { categoryGroupMap } = useLoaderData();
  const selected = useStableOption(
    options.find((option) => option.categoryID === value),
    "categoryID",
    "categoryName",
  );
  return (
    <Autocomplete
      autoHighlight
      disableClearable
      openOnFocus
      value={selected}
      onChange={(_event, option) => onChange(option.categoryID)}
      options={options}
      isOptionEqualToValue={(option, current) =>
        option.categoryID === current?.categoryID
      }
      groupBy={(option) => option.catGroupID}
      getOptionLabel={(option) => option.categoryName}
      getOptionKey={(option) => option.categoryID}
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
          label={label}
          error={Boolean(error)}
          helperText={error || undefined}
        />
      )}
    />
  );
}

/**
 * Adds or edits one envelope transfer in a full-screen dialog (the grid's
 * list view on a phone has no inline editing). The rules are the grid cells':
 * an amount above 0 (formulas work) and two different envelopes; deleted
 * envelopes only on rows that have them.
 *
 * `row` is the transfer to edit, or null for a new one. The dialog saves
 * through `saveRow` (the page's save), updates the grid with `updateRows`,
 * records the undo step and calls `onChange` once (balances). `deleteRow(row)`
 * is the page's own delete.
 *
 * Without a grid (the Dashboard's "Move money here") leave out `apiRef` and
 * `history`: the dialog then only saves and calls `onChange`. `initial` presets
 * a new transfer: `{ toCategoryID, fromCategoryID, amount }` (amount as text).
 */
export default function TransferEditDialog({
  row,
  apiRef,
  history,
  saveRow,
  deleteRow,
  onChange,
  onClose,
  initial,
}) {
  const { categories } = useLoaderData();
  const isNew = row === null;
  const [date, setDate] = useState(() =>
    isNew ? DateTime.now() : toDateTime(row.catTranDate),
  );
  const [amount, setAmount] = useState(() =>
    isNew
      ? (initial?.amount ?? "")
      : row.catTranAmt == null
        ? ""
        : String(row.catTranAmt),
  );
  const [fromID, setFromID] = useState(
    row?.fromCategoryID ?? initial?.fromCategoryID ?? AVAILABLE_TO_BUDGET,
  );
  const [toID, setToID] = useState(
    row?.toCategoryID ?? initial?.toCategoryID ?? null,
  );
  const [memo, setMemo] = useState(row?.catTranMemo ?? "");
  const [extra, setExtra] = useState(Boolean(row?.catTranExtra));
  const [showErrors, setShowErrors] = useState(false);

  const envelopeOptions = categories.filter(
    (category) =>
      category.categoryDeleted !== 1 ||
      category.categoryID === row?.fromCategoryID ||
      category.categoryID === row?.toCategoryID,
  );
  const amountValue = parseAmount(amount);
  const errors = {
    date: date?.isValid ? null : "Pick a date",
    amount:
      Number.isNaN(amountValue) || amountValue <= 0
        ? "Enter an amount above 0"
        : null,
    from: fromID ? null : "Pick an envelope",
    to: !toID
      ? "Pick an envelope"
      : toID === fromID
        ? "Pick a different envelope"
        : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    const memoChanged = memo !== (row?.catTranMemo ?? "");
    const values = {
      catTranDate: date,
      catTranAmt: amountValue,
      fromCategoryID: fromID,
      toCategoryID: toID,
      // A memo left as it was keeps its null or its text exactly
      catTranMemo: memoChanged ? memo.trim() || null : row?.catTranMemo,
    };
    // The flag keeps its stored form (0/1 or a boolean) unless it was switched
    if (isNew || extra !== Boolean(row.catTranExtra))
      values.catTranExtra = extra;

    if (isNew) {
      const saved = await saveRow({
        ...values,
        newRow: true,
        catTranID: undefined,
      });
      // Same as a row added and saved in the grid: `newRow: false` keeps the
      // green "new row" tint, so the card just added stands out
      const gridRow = { ...saved, gridRowID: saved.catTranID, newRow: false };
      apiRef?.current.updateRows([gridRow]);
      history?.recordSave(gridRow, { newRow: true });
    } else {
      const updated = { ...row, ...values };
      if (equalRow(updated, row)) return;
      const saved = await saveRow(updated);
      apiRef?.current.updateRows([saved]);
      history?.recordSave(saved, row);
    }
    onChange();
  };

  return (
    <RowEditDialog
      title={isNew ? "Add transfer" : "Edit transfer"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={isNew ? undefined : () => deleteRow(row)}
      deleteLabel="Delete transfer"
      apiRef={apiRef}
      gridRow={row}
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
      <EnvelopeField
        label="From envelope"
        value={fromID}
        onChange={setFromID}
        options={envelopeOptions}
        error={showErrors && errors.from}
      />
      <EnvelopeField
        label="To envelope"
        value={toID}
        onChange={setToID}
        options={envelopeOptions}
        error={showErrors && errors.to}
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
            checked={extra}
            onChange={(event) => setExtra(event.target.checked)}
          />
        }
        label="Extra (doesn't count towards the monthly budget)"
      />
    </RowEditDialog>
  );
}
