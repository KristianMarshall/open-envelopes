// The full-screen dialog that adds or edits an activity in the phone's list
// view (the desktop grid edits inline). It has the grid's fields, only the
// ones the type uses: a trade's amount is worked out when it is saved unless
// one is typed, which works out the rate (USD) or the fee (CAD) instead, and
// the rarely used fields are behind "More fields". The
// owner (`ActivityGrid`) saves the row through the undo history.
import { useState } from "react";
import { Box, Button, MenuItem, Stack, TextField } from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import { OPTIONAL_FIELDS } from "./activityColumns";
import {
  ACTIVITY_TYPES,
  activityFromForm,
  formCounterpart,
  formTradeAmount,
  isTrade,
  usesSecurity,
} from "./activityFields";
import { formatCad, formatSignedCad } from "./portfolioFormat";
import SecurityPicker from "./SecurityPicker";
import { AddSecurityDialog } from "./SecurityDialogs";

/**
 * The amount the form shows: without its sign (the type gives it), and
 * empty for a trade, whose amount is worked out unless one is typed
 */
function amountText(row) {
  if (row?.activityAmount == null || isTrade(row.activityType)) return "";
  return Math.abs(row.activityAmount);
}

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
  activityAmount: amountText(row),
});

/**
 * The help under a trade's amount: what it works out to while it is empty,
 * else the rate (USD) or fee (CAD) the typed amount works out to
 */
function tradeAmountHelp(fields, currency) {
  const isUsd = currency === "USD";
  if (String(fields.activityAmount ?? "").trim() === "") {
    const workedOut = formTradeAmount(fields, currency);
    const total =
      workedOut == null
        ? "from shares × price when saved"
        : `to ${formatSignedCad(workedOut)}`;
    return `Works out ${total}. Type the broker's amount to work out the ${isUsd ? "rate" : "fee"} instead.`;
  }
  const counterpart = formCounterpart(fields, currency);
  if (counterpart == null)
    return `Works out the ${isUsd ? "rate" : "fee"} when saved.`;
  if (isUsd) return `Works out the USD/CAD rate: ${counterpart.toFixed(4)}.`;
  if (counterpart < 0)
    return fields.activityType === "buy"
      ? "The amount is less than shares × price; check the price."
      : "The amount is more than shares × price; check the price.";
  return `Works out the fee: ${formatCad(counterpart)}.`;
}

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
  const [showMore, setShowMore] = useState(() =>
    OPTIONAL_FIELDS.some((field) => row?.[field] != null),
  );

  const type = fields.activityType;
  const currency = security?.securityCurrency;
  const isUsd = currency === "USD";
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

  const save = () => {
    const activity = activityFromForm(fields, security);
    // A trade's empty amount isn't sent: the server works it out from the
    // rate and fee (or keeps it when nothing it comes from changed). A typed
    // one is sent only when it differs from the saved amount (the owner
    // sends what changed), and then works out the rate or fee.
    if (isTrade(type) && activity.activityAmount == null)
      delete activity.activityAmount;
    return onSave(activity);
  };

  return (
    <>
      <RowEditDialog
        title={row ? "Edit activity" : "Add activity"}
        onClose={onClose}
        onSave={save}
        onDelete={onDelete}
        deleteLabel="Delete activity"
      >
        <Stack spacing={2}>
          <DatePicker
            label="Date"
            value={fields.activityDate}
            onChange={(value) => set("activityDate", value)}
          />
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
              {number("activityPrice", isUsd ? "Price (USD)" : "Price")}
              {number("activityFee", isUsd ? "Fee (USD)" : "Fee")}
              {isUsd &&
                number(
                  "activityConversionRate",
                  "USD/CAD",
                  "The day's close is filled in when saved, unless the amount is typed.",
                )}
            </>
          )}
          {number(
            "activityAmount",
            "Amount (CAD)",
            isTrade(type) ? tradeAmountHelp(fields, currency) : undefined,
          )}
          {text("activityMemo", "Memo")}
          {showMore ? (
            <>
              <DatePicker
                label="Settlement date"
                value={fields.activityBookingDate}
                onChange={(value) => set("activityBookingDate", value)}
                slotProps={{
                  field: { clearable: true },
                  textField: {
                    helperText: "When the cash moved, if after the date.",
                  },
                }}
              />
              {isTrade(type) && (
                <>
                  {text(
                    "activityFillTime",
                    "Fill time",
                    "With the UTC offset: 2022-09-08T10:31-04:00",
                  )}
                  {number(
                    "activityNativeAmount",
                    isUsd ? "Broker fill amount (USD)" : "Broker fill amount",
                    "Replaces shares × price.",
                  )}
                </>
              )}
              {usesSecurity(type) && text("activityConversionMemo", "Conversion memo")}
            </>
          ) : (
            <Button
              type="button"
              onClick={() => setShowMore(true)}
              sx={{ alignSelf: "flex-start" }}
            >
              More fields
            </Button>
          )}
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
