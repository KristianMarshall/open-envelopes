// Security picker shared by the activity form on phone and desktop.
import { useEffect, useState } from "react";
import { Autocomplete, TextField } from "@mui/material";
import { fetchWrapper } from "../../utils/api";

export default function SymbolEditCell({ securities, value, onChange, onSecurityAdded, onBusy }) {
  const [input, setInput] = useState("");
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const q = input.trim().toUpperCase();
  const canSearch = /^[A-Z0-9.^=-]{1,20}$/.test(q);
  const matches = result?.q === q ? result.matches : [];
  const options = [...new Map([
    ...matches,
    ...securities.filter((row) => row === value || `${row.securitySymbol} ${row.securityName}`.toUpperCase().includes(q)),
    ...(value ? [value] : []),
  ].map((row) => [row.securitySymbol, row])).values()];

  useEffect(() => {
    if (!canSearch) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const matches = await fetchWrapper({
          url: "portfolio/search", searchParams: { q }, additionalOptions: { signal: controller.signal },
        });
        if (!controller.signal.aborted) setResult({ q, matches });
      } catch {
        if (!controller.signal.aborted) setResult({ q, matches: [], failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [canSearch, q]);

  const select = async (_event, option) => {
    setSaveError(null);
    if (!option || option.securityID) {
      onChange(option);
      return;
    }
    setSaving(true);
    onBusy(true);
    try {
      const security = await fetchWrapper({ method: "POST", url: "portfolio/securities", body: option });
      onSecurityAdded(security);
      onChange(security);
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
      onBusy(false);
    }
  };

  const searchError = result?.q === q && result.failed;
  return (
    <Autocomplete
      value={value}
      onChange={select}
      onInputChange={(_event, text, reason) => setInput(reason === "input" ? text : "")}
      disabled={saving}
      loading={canSearch && result?.q !== q}
      options={options}
      getOptionKey={(option) => option.securitySymbol}
      getOptionLabel={(option) => `${option.securitySymbol} · ${option.securityName} (${option.securityCurrency})`}
      isOptionEqualToValue={(option, current) => option.securitySymbol === current.securitySymbol}
      filterOptions={(items) => items}
      renderInput={(params) => (
        <TextField {...params} label="Security" required error={Boolean(saveError)}
          helperText={saveError || (searchError ? "Market search is unavailable. You can add a security manually." : "Search saved securities or enter a market ticker.")} />
      )}
    />
  );
}
