import { useState } from "react";
import { TextField } from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";

/**
 * Adds or renames an envelope group on Budget Config in a full-screen dialog
 * (list view on a phone). `row` is the group's header row, or null for a new
 * group. `onSave(name)` saves; `onDelete(row)`, only given for an empty group,
 * deletes it.
 */
export default function BudgetGroupDialog({ row, onSave, onDelete, onClose }) {
  const isNew = row === null;
  const [name, setName] = useState(row?.categoryName ?? "");
  const [showError, setShowError] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      setShowError(true);
      return false;
    }
    if (!isNew && name.trim() === row.categoryName) return;
    await onSave(name.trim());
  };

  return (
    <RowEditDialog
      title={isNew ? "Add group" : "Edit group"}
      onClose={onClose}
      onSave={handleSave}
      onDelete={onDelete ? () => onDelete(row) : undefined}
      deleteLabel="Delete group"
    >
      <TextField
        label="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        autoComplete="off"
        fullWidth
        error={showError}
        helperText={showError ? "Enter a name" : undefined}
      />
    </RowEditDialog>
  );
}
