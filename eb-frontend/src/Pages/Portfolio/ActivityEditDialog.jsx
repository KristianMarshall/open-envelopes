// Shared portfolio activity form: full-screen on phones, modal on desktop.
import { useId, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import { activityBody, activityLabels } from "./activityFields";
import { AddSecurityDialog } from "./SecurityDialogs";
import SymbolEditCell from "./SymbolEditCell";

export default function ActivityEditDialog({ row, date, accountID, accounts, securities, onSecurityAdded, isListView, onSave, onDelete, onClose }) {
  const titleID = useId();
  const [fields, setFields] = useState(() => ({
    ...row,
    portfolioAccountID: row?.portfolioAccountID ?? accountID ?? accounts.find((account) => !account.portfolioAccountHidden)?.portfolioAccountID ?? accounts[0]?.portfolioAccountID ?? "",
    activityType: row?.activityType ?? "buy",
    activityDate: DateTime.fromISO(row?.activityDate ?? date),
    activityBookingDate: row?.activityBookingDate ? DateTime.fromISO(row.activityBookingDate) : null,
  }));
  const [security, setSecurity] = useState(() => securities.find((item) => item.securityID === row?.securityID) ?? null);
  const [addSecurity, setAddSecurity] = useState(false);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { activityType: type } = fields;
  const trade = type === "buy" || type === "sell";
  const needsSecurity = trade || type === "dividend";
  const debit = type === "buy" || type === "withdrawal";
  const currency = security?.securityCurrency ?? "native currency";
  const set = (key, value) => setFields((current) => ({ ...current, [key]: value }));
  const change = (key) => (event) => set(key, event.target.value);
  const decimal = (key, label, helperText) => (
    <TextField label={label} value={fields[key] ?? ""} onChange={change(key)}
      helperText={helperText} fullWidth slotProps={{ htmlInput: { inputMode: "decimal" } }} />
  );
  const save = async () => {
    if (savingSecurity) throw new Error("Wait for the selected security to finish saving.");
    await onSave(activityBody(fields, security));
  };
  const run = async (action) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch (caught) {
      setError(caught.message);
      setBusy(false);
    }
  };
  const title = row ? "Edit activity" : "Add activity";
  const fieldsContent = (
    <Box component="fieldset" disabled={busy} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
      <Stack spacing={2}>
        <TextField select label="Investment account" value={fields.portfolioAccountID} onChange={change("portfolioAccountID")}>
          {accounts.filter((account) => !account.portfolioAccountHidden || account.portfolioAccountID === fields.portfolioAccountID).map((account) => (
            <MenuItem key={account.portfolioAccountID} value={account.portfolioAccountID}>{account.portfolioAccountName}</MenuItem>
          ))}
        </TextField>
        <Stack direction={isListView ? "column" : "row"} spacing={2}>
          <TextField select label="Activity type" value={type} onChange={change("activityType")} fullWidth>
            {Object.entries(activityLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <DatePicker label="Activity date" value={fields.activityDate} onChange={(value) => set("activityDate", value)} slotProps={{ textField: { fullWidth: true } }} />
        </Stack>
        {needsSecurity && (
          <Box>
            <SymbolEditCell securities={securities} value={security} onChange={setSecurity} onSecurityAdded={onSecurityAdded} onBusy={setSavingSecurity} />
            <Button type="button" disabled={savingSecurity} onClick={() => setAddSecurity(true)}>Add security manually</Button>
          </Box>
        )}
        {trade && (
          <Stack direction={isListView ? "column" : "row"} spacing={2}>
            {decimal("activityQuantity", "Shares")}
            {decimal("activityPrice", `Fill price (${currency})`)}
          </Stack>
        )}
        {needsSecurity && (
          <Stack direction={isListView ? "column" : "row"} spacing={2}>
            {decimal("activityNativeAmount", `Gross amount (${currency})`, "Optional, before fees.")}
            {decimal("activityFee", `Fee (${currency})`, "Optional. Never added again to a booked CAD amount.")}
          </Stack>
        )}
        {decimal("activityAmount", `Booked CAD ${debit ? "debit" : "credit"}`, security?.securityCurrency === "USD"
          ? `Enter the broker's exact ${debit ? "negative debit" : "positive credit"}. Leave blank until booked.`
          : `Enter the exact ${debit ? "negative debit" : "positive credit"}${needsSecurity ? ", or leave blank to calculate it from the CAD fill or gross amount" : ""}.`)}
        <DatePicker label="CAD booking date" value={fields.activityBookingDate}
          minDate={fields.activityDate?.isValid ? fields.activityDate : undefined}
          onChange={(value) => set("activityBookingDate", value)}
          slotProps={{ field: { clearable: true }, textField: { fullWidth: true, helperText: "Leave blank if the same as the activity date." } }} />
        <Box component="details">
          <Box component="summary" sx={{ cursor: "pointer" }}>Optional details</Box>
          <Stack spacing={2} sx={{ mt: 2 }}>
            {trade && <TextField label="Fill time with UTC offset" value={fields.activityFillTime ?? ""} onChange={change("activityFillTime")} helperText="For example: 2026-11-20T10:30:00-05:00" />}
            {needsSecurity && decimal("activityConversionRate", "Broker conversion rate", "For reference only; does not change booked cash.")}
            {needsSecurity && <TextField label="Conversion memo" value={fields.activityConversionMemo ?? ""} onChange={change("activityConversionMemo")} slotProps={{ htmlInput: { maxLength: 255 } }} />}
            <TextField label="Memo" value={fields.activityMemo ?? ""} onChange={change("activityMemo")} slotProps={{ htmlInput: { maxLength: 255 } }} />
          </Stack>
        </Box>
      </Stack>
    </Box>
  );
  return (
    <>
      {isListView ? (
        <RowEditDialog title={title} onClose={onClose} onSave={save} onDelete={onDelete} deleteLabel="Delete activity">
          {fieldsContent}
        </RowEditDialog>
      ) : (
        <Dialog open fullWidth maxWidth="sm" aria-labelledby={titleID} onClose={busy ? undefined : onClose}
          slotProps={{ paper: { component: "form", noValidate: true, onSubmit: (event) => { event.preventDefault(); run(save); } } }}>
          <DialogTitle id={titleID}>{title}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ pt: 1 }}>
              {error && <Alert severity="error">{error}</Alert>}
              {fieldsContent}
            </Stack>
          </DialogContent>
          <DialogActions>
            {onDelete && <Button color="error" disabled={busy} onClick={() => run(onDelete)} sx={{ mr: "auto" }}>Delete activity</Button>}
            <Button disabled={busy} onClick={onClose}>Cancel</Button>
            <Button variant="contained" type="submit" disabled={busy || savingSecurity}>Save</Button>
          </DialogActions>
        </Dialog>
      )}
      {addSecurity && <AddSecurityDialog open onClose={() => setAddSecurity(false)} onSaved={(saved) => { onSecurityAdded(saved); setSecurity(saved); }} />}
    </>
  );
}
