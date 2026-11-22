// The Symbol field of the phone's activity dialog (the grid has its own cell,
// `SymbolEditCell`): the saved securities, and as you type, matches from
// Yahoo Finance's search. Picking a match saves it.
import { useState } from "react";
import Autocomplete from "@mui/material/Autocomplete";
import { TextField } from "@mui/material";
import { AddSecurityDialog } from "./SecurityDialogs";
import { saveSecurity, useSecuritySearch } from "./securitySearch";

const label = (security) =>
  `${security.securitySymbol} · ${security.securityName}` +
  ` (${security.securityCurrency})`;

/**
 * `value` is the chosen security (or null). `onChange(security)` is called
 * with a saved security, and `onSaved()` after one was added.
 */
export default function SecurityPicker({
  securities,
  value,
  onChange,
  onSaved,
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  // The text typed when "Add by hand" was chosen, while its dialog is open
  const [addingText, setAddingText] = useState(null);
  const { matches, loading, failed } = useSecuritySearch(input);

  const results = matches.filter(
    (match) =>
      !securities.some((item) => item.securitySymbol === match.securitySymbol),
  );
  const typed = input.trim().toLowerCase();
  const saved = securities.filter((security) =>
    `${security.securitySymbol} ${security.securityName}`
      .toLowerCase()
      .includes(typed),
  );

  const choose = async (option) => {
    setError(null);
    if (option?.addByHand) return setAddingText(option.text);
    if (!option || option.securityID) return onChange(option);
    setSaving(true);
    try {
      const security = await saveSecurity(option);
      onSaved();
      onChange(security);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  };

  // Yahoo found nothing, or is down: the last entry adds the typed text
  const addByHand =
    typed && !loading && results.length === 0
      ? [
          {
            addByHand: true,
            text: input.trim(),
            securitySymbol: `add:${typed}`,
          },
        ]
      : [];

  return (
    <>
      <Autocomplete
        value={value}
        onChange={(_event, option) => choose(option)}
        onInputChange={(_event, text, reason) =>
          setInput(reason === "input" ? text : "")
        }
        disabled={saving}
        loading={loading}
        options={[...saved, ...results, ...addByHand]}
        // Filtered above, so Yahoo's matches aren't dropped by the typed text
        filterOptions={(options) => options}
        getOptionKey={(option) => option.securitySymbol}
        getOptionLabel={(option) =>
          option.addByHand ? `Add "${option.text}" by hand…` : label(option)
        }
        isOptionEqualToValue={(option, chosen) =>
          option.securitySymbol === chosen.securitySymbol
        }
        renderInput={(params) => (
          <TextField
            {...params}
            label="Security"
            error={Boolean(error)}
            helperText={
              error ||
              (failed
                ? "Search is unavailable. Type the symbol and add it by hand."
                : "Search your securities, or type a ticker.")
            }
          />
        )}
      />
      {addingText !== null && (
        <AddSecurityDialog
          initialSymbol={addingText}
          onSaved={(security) => {
            onSaved();
            onChange(security);
          }}
          onClose={() => setAddingText(null)}
        />
      )}
    </>
  );
}
