// Manual security and price entry for securities unavailable from market search.
import { useState } from "react";
import {
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import { DatePicker } from "#mui-x/datePickers";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { parseAmount } from "../../utils/amount";

export function AddSecurityDialog({ open, onClose, onSaved }) {
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("CAD");
  const [securityType, setSecurityType] = useState("equity");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const reset = () => {
    setSymbol("");
    setName("");
    setCurrency("CAD");
    setSecurityType("equity");
    setError(null);
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const security = await fetchWrapper({
        method: "POST",
        url: "portfolio/security",
        body: {
          securitySymbol: symbol.trim().toUpperCase(),
          securityName: name.trim(),
          securityCurrency: currency,
          securityType: securityType || null,
        },
      });
      onSaved(security);
      reset();
      onClose();
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Add security manually</DialogTitle>
      <form onSubmit={save}>
        <DialogContent>
          <Stack spacing={2}>
            {error && <TextField value={error} label="Could not save" error InputProps={{ readOnly: true }} />}
            <TextField label="Symbol" value={symbol} onChange={(event) => setSymbol(event.target.value)} required inputProps={{ maxLength: 20 }} />
            <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} required inputProps={{ maxLength: 255 }} />
            <TextField select label="Currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <MenuItem value="CAD">CAD</MenuItem>
              <MenuItem value="USD">USD</MenuItem>
            </TextField>
            <TextField label="Type" value={securityType} onChange={(event) => setSecurityType(event.target.value)} helperText="Optional classification, such as ETF or equity" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !symbol.trim() || !name.trim()}>Add security</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function ManualPriceDialog({ open, onClose, securities, onSaved }) {
  const [security, setSecurity] = useState(null);
  const [priceDate, setPriceDate] = useState(DateTime.now());
  const [price, setPrice] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const amount = parseAmount(price);
  const save = async (event) => {
    event.preventDefault();
    if (!security || !priceDate?.isValid || !Number.isFinite(amount) || amount <= 0) return;
    setBusy(true);
    setError(null);
    try {
      await fetchWrapper({
        method: "POST",
        url: "portfolio/price",
        body: {
          securityID: security.securityID,
          priceDate: priceDate.toISODate(),
          priceClose: amount,
        },
      });
      onSaved();
      onClose();
    } catch (caught) {
      setError(caught.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Set a manual price</DialogTitle>
      <form onSubmit={save}>
        <DialogContent>
          <Stack spacing={2}>
            {error && <TextField value={error} label="Could not save" error slotProps={{ input: { readOnly: true } }} />}
            <Autocomplete
              value={security}
              onChange={(_event, value) => setSecurity(value)}
              options={securities}
              isOptionEqualToValue={(option, value) => option.securityID === value?.securityID}
              getOptionLabel={(option) => option ? `${option.securitySymbol} · ${option.securityName}` : ""}
              renderInput={(params) => <TextField {...params} label="Security" required />}
            />
            <DatePicker label="Price date" value={priceDate} onChange={setPriceDate} slotProps={{ textField: { fullWidth: true } }} />
            <TextField
              label={`Close price (${security?.securityCurrency ?? "security currency"})`}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              inputMode="decimal"
              required
              error={price !== "" && (!Number.isFinite(amount) || amount <= 0)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !security || !priceDate?.isValid || !Number.isFinite(amount) || amount <= 0}>Save price</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
