import { useState } from "react";
import { Autocomplete, TextField } from "@mui/material";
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

const typeGroups = { asset: "Assets", liability: "Liabilities" };

const toDateTime = (value) =>
  DateTime.isDateTime(value) ? value : DateTime.fromISO(value);

/**
 * Adds or edits one net worth entry in a full-screen dialog (the grid's list
 * view on a phone has no inline editing). The rules are the grid's: a date,
 * an amount that is a number (0 is valid: sold or paid off) and an item. The
 * amount is signed by the item's type when saved, as in the grid. Creating a
 * new item stays on the desktop grid.
 *
 * `row` is the entry to edit, or null for a new one. The dialog saves through
 * `saveRow(row, original)` (the page's save, which returns the saved row, or
 * `original` itself when there was nothing to save), updates the grid with
 * `updateRows`, records the undo step and calls `onChange` once.
 * `deleteRow(row)` is the page's own delete.
 */
export default function NetWorthEditDialog({
  row,
  apiRef,
  history,
  saveRow,
  deleteRow,
  onChange,
  onClose,
}) {
  const { netWorthCategories } = useLoaderData();
  const isNew = row === null;
  const [date, setDate] = useState(() =>
    isNew ? DateTime.now() : toDateTime(row.netWorthDate),
  );
  const [amount, setAmount] = useState(() =>
    isNew || row.netWorthAmt == null ? "" : String(row.netWorthAmt),
  );
  const [catID, setCatID] = useState(row?.netWorthCatID ?? null);
  const [memo, setMemo] = useState(row?.netWorthMemo ?? "");
  const [showErrors, setShowErrors] = useState(false);

  // Assets, then liabilities. Hidden and deleted items only on an entry that
  // already has one.
  const itemOptions = netWorthCategories
    .filter(
      (item) =>
        item.netWorthCatID === row?.netWorthCatID ||
        (!item.netWorthCatDeleted && !item.netWorthCatHidden),
    )
    .sort(
      (a, b) =>
        (a.netWorthCatType === "liability") -
        (b.netWorthCatType === "liability"),
    );
  const selectedItem = useStableOption(
    netWorthCategories.find((item) => item.netWorthCatID === catID),
    "netWorthCatID",
    "netWorthCatName",
  );
  const amountValue = parseAmount(amount);
  const errors = {
    date: date?.isValid ? null : "Pick a date",
    amount: Number.isNaN(amountValue) ? "Enter the amount as a number" : null,
    item: catID ? null : "Pick an asset or liability",
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    const memoChanged = memo !== (row?.netWorthMemo ?? "");
    const values = {
      netWorthDate: date.toISODate(),
      netWorthAmt: amountValue,
      netWorthCatID: catID,
      // A memo left as it was keeps its null or its text exactly
      netWorthMemo: memoChanged ? memo.trim() || null : row?.netWorthMemo,
    };

    if (isNew) {
      const saved = await saveRow({ ...values, newRow: true });
      // The row as the grid holds a saved row (it keeps the "new row" tint)
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, { newRow: true });
    } else {
      const saved = await saveRow({ ...row, ...values }, row);
      if (saved === row) return;
      apiRef.current.updateRows([saved]);
      history.recordSave(saved, row);
    }
    onChange();
  };

  return (
    <RowEditDialog
      title={isNew ? "Add entry" : "Edit entry"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={isNew ? undefined : () => deleteRow(row)}
      deleteLabel="Delete entry"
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
      <Autocomplete
        autoHighlight
        disableClearable
        openOnFocus
        value={selectedItem}
        onChange={(_event, item) => setCatID(item.netWorthCatID)}
        options={itemOptions}
        isOptionEqualToValue={(option, current) =>
          option.netWorthCatID === current?.netWorthCatID
        }
        groupBy={(option) => typeGroups[option.netWorthCatType]}
        getOptionLabel={(option) => option.netWorthCatName}
        getOptionKey={(option) => option.netWorthCatID}
        renderGroup={(params) => (
          <li key={params.key}>
            <GroupHeader>{params.group}</GroupHeader>
            <GroupItems>{params.children}</GroupItems>
          </li>
        )}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Item"
            error={showErrors && Boolean(errors.item)}
            helperText={showErrors ? errors.item : undefined}
          />
        )}
      />
      <AmountField
        value={amount}
        onChange={setAmount}
        error={showErrors && Boolean(errors.amount)}
        helperText={showErrors ? errors.amount : undefined}
      />
      <TextField
        label="Memo"
        value={memo}
        onChange={(event) => setMemo(event.target.value)}
        autoComplete="off"
        fullWidth
      />
    </RowEditDialog>
  );
}
