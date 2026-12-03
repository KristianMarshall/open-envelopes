import { useState } from "react";
import { Box, Button, MenuItem, TextField, Typography } from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { parseAmount } from "../../utils/amount";
import {
  currencyFormatter,
  formatMoney,
  monthlyBudget,
} from "../../utils/common";

function Stat({ label, value }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Typography variant="caption" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography noWrap sx={{ fontWeight: "bold" }}>
        {formatMoney(value || 0)}
      </Typography>
    </Box>
  );
}

/**
 * Adds or edits one envelope in a full-screen dialog (the Dashboard's list
 * view on a phone has no inline editing): its name and its budget, which is
 * for the period of its frequency (set in Budget Config). A new envelope also
 * picks its group; moving one to another group stays in Budget Config.
 *
 * `row` is the Dashboard row to edit, or null for a new one. `onSave(values)`
 * gets `{ Envelope, categoryBudget, catGroupID }` and saves; `onDelete(row)`
 * deletes, and is only offered for an envelope with no balance.
 * `onMoveMoney(row)`, when given, adds a "Move money here" button to an
 * existing envelope.
 */
export default function EnvelopeEditDialog({
  row,
  apiRef,
  groups,
  onSave,
  onDelete,
  onMoveMoney,
  onClose,
}) {
  const isNew = row === null;
  const [name, setName] = useState(row?.Envelope ?? "");
  const [budget, setBudget] = useState(() =>
    row?.categoryBudget == null ? "" : String(row.categoryBudget),
  );
  const [groupID, setGroupID] = useState(row?.catGroupID ?? "");
  const [showErrors, setShowErrors] = useState(false);

  const budgetValue = budget.trim() === "" ? 0 : parseAmount(budget);
  const errors = {
    name: name.trim() ? null : "Enter a name",
    budget:
      Number.isNaN(budgetValue) || budgetValue < 0
        ? "Enter an amount of 0 or more"
        : null,
    group: groupID ? null : "Pick a group",
  };
  const hasErrors = Object.values(errors).some(Boolean);

  // A budget that isn't monthly says what it comes to per month (real in
  // privacy mode, like the field it is about)
  const isMonthly = !row?.timeOpLength || row.timeOpLength === 12;
  const budgetHelp = isMonthly
    ? undefined
    : `${row.timeOpName}: ${currencyFormatter.format(
        monthlyBudget(budgetValue, row.timeOpLength),
      )} a month`;

  const handleSave = async () => {
    if (hasErrors) {
      setShowErrors(true);
      return false;
    }
    const values = {
      Envelope: name.trim(),
      categoryBudget: budgetValue,
      catGroupID: groupID,
    };
    if (
      !isNew &&
      values.Envelope === row.Envelope &&
      values.categoryBudget === (row.categoryBudget ?? 0)
    )
      return;
    await onSave(values);
  };

  return (
    <RowEditDialog
      title={isNew ? "Add envelope" : "Edit envelope"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={!isNew && !row.Balance ? () => onDelete(row) : undefined}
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
      <AmountField
        label="Budget"
        value={budget}
        onChange={setBudget}
        error={showErrors && Boolean(errors.budget)}
        helperText={(showErrors && errors.budget) || budgetHelp}
      />
      {isNew ? (
        <TextField
          select
          label="Group"
          value={groupID}
          onChange={(event) => setGroupID(event.target.value)}
          fullWidth
          error={showErrors && Boolean(errors.group)}
          helperText={showErrors ? errors.group : undefined}
        >
          {groups.map((group) => (
            <MenuItem key={group.catGroupID} value={group.catGroupID}>
              {group.catGroupName}
            </MenuItem>
          ))}
        </TextField>
      ) : (
        <>
          <Box sx={{ display: "flex", gap: 2 }}>
            <Stat label="Balance" value={row.Balance} />
            <Stat label="Activity" value={row.Activity} />
            <Stat label="Budgeted" value={row["Total Budgeted"]} />
          </Box>
          {onMoveMoney && (
            <Button variant="outlined" onClick={() => onMoveMoney(row)}>
              Move money here
            </Button>
          )}
        </>
      )}
    </RowEditDialog>
  );
}
