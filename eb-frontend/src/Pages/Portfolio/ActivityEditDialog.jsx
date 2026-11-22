// The full-screen dialog that adds or edits an activity in the phone's list
// view (the desktop grid edits inline). The owner (`ActivityGrid`) saves
// the row through the undo history.
import { useState } from "react";
import { Box, Button, MenuItem, Stack, TextField } from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import {
  ACTIVITY_TYPES,
  activityFromForm,
  isDebit,
  isTrade,
  usesSecurity,
} from "./activityFields";
import SecurityPicker from "./SecurityPicker";
import { AddSecurityDialog } from "./SecurityDialogs";

/** The form's values for a row (a new one starts as a buy today) */
const formOf = (row, accountID, accounts) => ({
  ...row,
  portfolioAccountID:
    row?.portfolioAccountID ??
    accountID ??
    accounts.find((account) => !account.portfolioAccountHidden)
      ?.portfolioAccountID,
  activityType: row?.activityType ?? "buy",
  activityDate: DateTime.fromISO(row?.activityDate ?? DateTime.now().toISODate()),
  activityBookingDate: row?.activityBookingDate
    ? DateTime.fromISO(row.activityBookingDate)
    : null,
});

/**
 * `row` is the activity to edit, or null for a new one. `onSave(row)` and
 * `onDelete()` are async; the dialog closes when they resolve and shows what
 * they throw. `onSecuritySaved()` runs after a security was added.
 */
export default function ActivityEditDialog({
  row,
  accountID,
  accounts,
  securities,
  onSave,
  onDelete,
  onSecuritySaved,
  onClose,
}) {
  const [fields, setFields] = useState(() => formOf(row, accountID, accounts));
  const [security, setSecurity] = useState(
    () =>
      securities.find((item) => item.securityID === row?.securityID) ?? null,
  );
  const [addingSecurity, setAddingSecurity] = useState(false);

  const type = fields.activityType;
  const currency = security?.securityCurrency ?? "security currency";
  const set = (field, value) =>
    setFields((current) => ({ ...current, [field]: value }));
  const text = (field, label, helperText) => (
    <TextField
      label={label}
      value={fields[field] ?? ""}
      onChange={(event) => set(field, event.target.value)}
      helperText={helperText}
      fullWidth
    />
  );
  const number = (field, label, helperText) => (
    <TextField
      label={label}
      value={fields[field] ?? ""}
      onChange={(event) => set(field, event.target.value)}
      helperText={helperText}
      fullWidth
      slotProps={{ htmlInput: { inputMode: "decimal" } }}
    />
  );

  return (
    <>
      <RowEditDialog
        title={row ? "Edit activity" : "Add activity"}
        onClose={onClose}
        onSave={() => onSave(activityFromForm(fields, security))}
        onDelete={onDelete}
        deleteLabel="Delete activity"
      >
        <Stack spacing={2}>
          <TextField
            select
            label="Account"
            value={fields.portfolioAccountID ?? ""}
            onChange={(event) => set("portfolioAccountID", event.target.value)}
          >
            {accounts.map((account) => (
              <MenuItem
                key={account.portfolioAccountID}
                value={account.portfolioAccountID}
              >
                {account.portfolioAccountName}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Type"
            value={type}
            onChange={(event) => set("activityType", event.target.value)}
          >
            {Object.entries(ACTIVITY_TYPES).map(([value, { label }]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <DatePicker
            label="Date"
            value={fields.activityDate}
            onChange={(value) => set("activityDate", value)}
          />
          {usesSecurity(type) && (
            <Box>
              <SecurityPicker
                securities={securities}
                value={security}
                onChange={setSecurity}
                onSaved={onSecuritySaved}
              />
              <Button type="button" onClick={() => setAddingSecurity(true)}>
                Add security manually
              </Button>
            </Box>
          )}
          {isTrade(type) && (
            <>
              {number("activityQuantity", "Shares")}
              {number("activityPrice", `Price (${currency})`)}
            </>
          )}
          {usesSecurity(type) && (
            <>
              {number("activityFee", `Fee (${currency})`)}
              {number(
                "activityNativeAmount",
                `Broker fill amount (${currency})`,
                "Optional.",
              )}
            </>
          )}
          {number(
            "activityAmount",
            `CAD ${isDebit(type) ? "debit (negative)" : "credit"}`,
            security?.securityCurrency === "USD"
              ? "What the broker booked. Leave empty until it is converted."
              : "Leave empty to work it out from the fill.",
          )}
          <DatePicker
            label="CAD booking date"
            value={fields.activityBookingDate}
            onChange={(value) => set("activityBookingDate", value)}
            slotProps={{
              field: { clearable: true },
              textField: { helperText: "Leave empty if the activity's date." },
            }}
          />
          {isTrade(type) &&
            text(
              "activityFillTime",
              "Fill time",
              "With the UTC offset: 2022-09-08T10:31-04:00",
            )}
          {usesSecurity(type) && (
            <>
              {number("activityConversionRate", "Conversion rate")}
              {text("activityConversionMemo", "Conversion memo")}
            </>
          )}
          {text("activityMemo", "Memo")}
        </Stack>
      </RowEditDialog>
      {addingSecurity && (
        <AddSecurityDialog
          onClose={() => setAddingSecurity(false)}
          onSaved={(saved) => {
            onSecuritySaved();
            setSecurity(saved);
          }}
        />
      )}
    </>
  );
}
