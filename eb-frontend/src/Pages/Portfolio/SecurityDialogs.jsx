// Two small dialogs for what the price search can't do: adding a security by
// hand (the Symbol pickers' last entry, when the search is unavailable or
// doesn't know it) and entering a closing price by hand (a row action of the
// holdings). Mount each only while it is open.
import { useId, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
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
import { saveSecurity } from "./securitySearch";

/** Runs `action`, closing the dialog when it works and showing why if not */
function useSubmit(action, onClose) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  };
  return { busy, error, submit };
}

/**
 * `initialSymbol` is what was typed in the picker that opened it;
 * `onSaved(security)` gets the security as saved.
 */
export function AddSecurityDialog({ initialSymbol = "", onClose, onSaved }) {
  const titleId = useId();
  const [symbol, setSymbol] = useState(initialSymbol.toUpperCase());
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState("CAD");
  const { busy, error, submit } = useSubmit(async () => {
    const security = await saveSecurity({
      securitySymbol: symbol.trim().toUpperCase(),
      securityName: name.trim(),
      securityCurrency: currency,
    });
    onSaved(security);
  }, onClose);

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="xs"
    >
      <Box component="form" onSubmit={submit}>
        <DialogTitle id={titleId}>Add a security</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Symbol"
              value={symbol}
              onChange={(event) => setSymbol(event.target.value)}
              required
              helperText="As Yahoo Finance writes it: VFV.TO, AAPL"
              slotProps={{ htmlInput: { maxLength: 20 } }}
            />
            <TextField
              label="Name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              slotProps={{ htmlInput: { maxLength: 255 } }}
            />
            <TextField
              select
              label="Currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
            >
              <MenuItem value="CAD">CAD</MenuItem>
              <MenuItem value="USD">USD</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || !symbol.trim() || !name.trim()}
          >
            Add security
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/**
 * A closing price typed by hand, which a fetched price never replaces.
 * `initialSecurity` is the one a row's action chose; `onSaved()` runs after
 * it was saved.
 */
export function ManualPriceDialog({
  securities,
  initialSecurity = null,
  onClose,
  onSaved,
}) {
  const titleId = useId();
  const [security, setSecurity] = useState(initialSecurity);
  const [priceDate, setPriceDate] = useState(DateTime.now());
  const [price, setPrice] = useState("");
  const close = Number(price.replace(/[$,]/g, ""));
  const valid = security && priceDate?.isValid && close > 0;
  const { busy, error, submit } = useSubmit(async () => {
    await fetchWrapper({
      method: "PUT",
      url: "portfolio/price",
      body: {
        securityID: security.securityID,
        priceDate: priceDate.toISODate(),
        priceClose: close,
      },
    });
    onSaved();
  }, onClose);

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="xs"
    >
      <Box component="form" onSubmit={submit}>
        <DialogTitle id={titleId}>Set a closing price</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <Autocomplete
              value={security}
              onChange={(_event, value) => setSecurity(value)}
              options={securities}
              isOptionEqualToValue={(option, value) =>
                option.securityID === value.securityID
              }
              getOptionLabel={(option) =>
                `${option.securitySymbol} · ${option.securityName}`
              }
              renderInput={(params) => (
                <TextField {...params} label="Security" required />
              )}
            />
            <DatePicker
              label="Price date"
              value={priceDate}
              onChange={setPriceDate}
            />
            <TextField
              label={`Closing price (${security?.securityCurrency ?? "security's currency"})`}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              required
              error={price !== "" && !(close > 0)}
              slotProps={{ htmlInput: { inputMode: "decimal" } }}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !valid}>
            Save price
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
