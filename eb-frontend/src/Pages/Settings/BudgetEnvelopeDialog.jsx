import { useState } from "react";
import { FormControlLabel, MenuItem, Switch, TextField } from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import { currencyFormatter, monthlyBudget } from "../../utils/common";

/**
 * Adds or edits one envelope on Budget Config in a full-screen dialog (the
 * grid's list view on a phone has no inline editing): the fields of the
 * desktop grid, which are its name, group, budget (for the period of its
 * frequency, with the monthly amount as help text), frequency and hidden.
 *
 * `row` is the envelope to edit, or null for a new one. `onSave(values)` gets
 * `{ categoryName, catGroupID, categoryBudget, timeOpID, categoryHidden }`
 * and saves; `onDelete(row)` deletes (the page asks about a balance itself).
 */
export default function BudgetEnvelopeDialog({
  row,
  groups,
  timeOptions,
  monthlyTimeOpID,
  onSave,
  onDelete,
  onClose,
}) {
  const isNew = row === null;
  const [name, setName] = useState(row?.categoryName ?? "");
  const [groupID, setGroupID] = useState(row?.catGroupID ?? 2);
  const [budget, setBudget] = useState(() =>
    row?.categoryBudget == null ? "" : String(row.categoryBudget),
  );
  const [timeOpID, setTimeOpID] = useState(row?.timeOpID ?? monthlyTimeOpID);
  const [hidden, setHidden] = useState(Boolean(row?.categoryHidden));
  const [showErrors, setShowErrors] = useState(false);

  const budgetValue = budget.trim() === "" ? 0 : parseAmount(budget);
  const errors = {
    name: name.trim() ? null : "Enter a name",
    budget: Number.isNaN(budgetValue) ? "Enter an amount as a number" : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const length = timeOptions.find(
    (option) => option.timeOpID === timeOpID,
  )?.timeOpLength;
  const budgetHelp =
    length && length !== 12
      ? `${currencyFormatter.format(monthlyBudget(budgetValue, length))} a month`
      : undefined;

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    const values = {
      categoryName: name.trim(),
      catGroupID: groupID,
      categoryBudget: budgetValue,
      timeOpID,
      categoryHidden: hidden,
    };
    if (
      !isNew &&
      values.categoryName === row.categoryName &&
      values.catGroupID === row.catGroupID &&
      values.categoryBudget === (row.categoryBudget ?? 0) &&
      values.timeOpID === (row.timeOpID ?? monthlyTimeOpID) &&
      values.categoryHidden === Boolean(row.categoryHidden)
    )
      return;
    await onSave(values);
  };

  return (
    <RowEditDialog
      title={isNew ? "Add envelope" : "Edit envelope"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={isNew ? undefined : () => onDelete(row)}
      deleteLabel="Delete envelope"
    >
      <TextField
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoComplete="off"
        fullWidth
        error={showErrors && Boolean(errors.name)}
        helperText={showErrors ? errors.name : undefined}
      />
      <TextField
        select
        label="Group"
        value={groupID}
        onChange={(event) => setGroupID(event.target.value)}
        fullWidth
      >
        {groups.map((group) => (
          <MenuItem key={group.catGroupID} value={group.catGroupID}>
            {group.catGroupName}
          </MenuItem>
        ))}
      </TextField>
      <AmountField
        label="Budget"
        value={budget}
        onChange={setBudget}
        error={showErrors && Boolean(errors.budget)}
        helperText={(showErrors && errors.budget) || budgetHelp}
      />
      <TextField
        select
        label="Frequency"
        value={timeOpID ?? ""}
        onChange={(event) => setTimeOpID(event.target.value)}
        fullWidth
      >
        {timeOptions.map((option) => (
          <MenuItem key={option.timeOpID} value={option.timeOpID}>
            {option.timeOpName}
          </MenuItem>
        ))}
      </TextField>
      <FormControlLabel
        control={
          <Switch
            checked={hidden}
            onChange={(event) => setHidden(event.target.checked)}
          />
        }
        label="Hidden"
      />
    </RowEditDialog>
  );
}
