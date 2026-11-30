import { useState } from "react";
import { FormControlLabel, MenuItem, Switch, TextField } from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import { currencyFormatter, monthlyBudget } from "../../utils/common";
import { budgetFromField, isFormula } from "./budgetFormula";

/**
 * Adds or edits one envelope on Budget Config in a full-screen dialog (the
 * grid's list view on a phone has no inline editing): the fields of the
 * desktop grid, which are its name, group, budget (for the period of its
 * frequency, with the monthly amount as help text), frequency and hidden.
 *
 * The budget can be a formula, as in the grid: the field shows the stored
 * formula (with what it works out to under it), and a typed `=...` is worked
 * out by the page's grid when saved. A typed number replaces a formula. A
 * reference to another envelope shows as the grid stores it
 * (`REF(COLUMN(...), ROW(<id>))`): list view has no column letters or row
 * numbers to write `B2` with.
 *
 * `row` is the envelope to edit, or null for a new one. `onSave(values)` gets
 * `{ categoryName, catGroupID, timeOpID, categoryHidden }` plus the budget's
 * fields from `budgetFromField` (none when the formula is unchanged) and
 * saves; `onDelete(row)` deletes (the page asks about a balance itself).
 */
export default function BudgetEnvelopeDialog({
  row,
  apiRef,
  groups,
  timeOptions,
  monthlyTimeOpID,
  onSave,
  onDelete,
  onClose,
}) {
  const isNew = row === null;
  const storedFormula = row?.categoryBudgetFormula ?? undefined;
  const [name, setName] = useState(row?.categoryName ?? "");
  const [groupID, setGroupID] = useState(row?.catGroupID ?? 2);
  const [budget, setBudget] = useState(
    () =>
      storedFormula ??
      (row?.categoryBudget == null ? "" : String(row.categoryBudget)),
  );
  const [timeOpID, setTimeOpID] = useState(row?.timeOpID ?? monthlyTimeOpID);
  const [hidden, setHidden] = useState(Boolean(row?.categoryHidden));
  const [showErrors, setShowErrors] = useState(false);

  const budgetFields = budgetFromField(budget, storedFormula);
  const errors = {
    name: name.trim() ? null : "Enter a name",
    budget: budgetFields ? null : "Enter an amount as a number, or a formula",
  };
  const hasErrors = Object.values(errors).some(Boolean);

  // What the budget comes to, where that is known before saving: a number,
  // the stored formula's result, or a typed formula of plain arithmetic. The
  // grid works out the rest (INCOME(), references) when it is saved.
  const formula = isFormula(budget.trim());
  let budgetValue = budgetFields?.categoryBudget;
  if (formula)
    budgetValue =
      budgetFields?.categoryBudgetFormula === undefined
        ? row.categoryBudget
        : parseAmount(budget);
  const known = Number.isFinite(budgetValue);
  const length = timeOptions.find(
    (option) => option.timeOpID === timeOpID,
  )?.timeOpLength;
  const helpParts = [];
  if (formula)
    helpParts.push(
      known
        ? `= ${currencyFormatter.format(budgetValue)}`
        : "Worked out when you save",
    );
  if (known && length && length !== 12)
    helpParts.push(
      `${currencyFormatter.format(monthlyBudget(budgetValue, length))} a month`,
    );
  const budgetHelp = helpParts.length > 0 ? helpParts.join(" · ") : undefined;

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    const values = {
      categoryName: name.trim(),
      catGroupID: groupID,
      timeOpID,
      categoryHidden: hidden,
      ...budgetFields,
    };
    // The stored formula kept, or the same plain number
    const budgetUnchanged =
      !("categoryBudgetFormula" in budgetFields) ||
      (budgetFields.categoryBudgetFormula === null &&
        storedFormula === undefined &&
        budgetFields.categoryBudget === (row?.categoryBudget ?? 0));
    if (
      !isNew &&
      budgetUnchanged &&
      values.categoryName === row.categoryName &&
      values.catGroupID === row.catGroupID &&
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
      apiRef={apiRef}
      gridRow={row}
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
