// The activity grid's Symbol cell, like the Vendor and Envelope cells: an
// autocomplete of the securities already saved and, as you type, matches from
// Yahoo Finance's search. Picking a match saves the security. The cell's
// value is the security's ID.
import { use, useRef, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { useGridApiContext } from "#mui-x/dataGrid";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { Box } from "@mui/material";
import AutocompleteEditTextField from "../../Components/CustomEditCells/AutocompleteEditTextField";
import autocompleteEditCellSx from "../../Components/CustomEditCells/autocompleteEditCellSx";
import keepEnterInList from "../../Components/CustomEditCells/keepEnterInList";
import {
  GroupHeader,
  GroupItems,
} from "../../Components/CustomEditCells/AutocompleteGroups";
import { StateContext } from "../../Context";
import { AddSecurityDialog } from "./SecurityDialogs";
import { saveSecurity, useSecuritySearch } from "./securitySearch";

const YOURS = "Your securities";
const SEARCH = "From Yahoo Finance";
const BY_HAND = "Add by hand";

const filter = createFilterOptions({
  trim: true,
  stringify: (option) => `${option.securitySymbol} ${option.securityName}`,
});

export function SymbolEditCell({ id, value, field, error, hasFocus }) {
  const apiRef = useGridApiContext();
  const { securities } = useLoaderData();
  const { revalidate } = useRevalidator();
  const { setSnackbar } = use(StateContext);
  const [input, setInput] = useState("");
  // A security saved a moment ago, before the loader has it
  const [added, setAdded] = useState(null);
  const { matches, loading } = useSecuritySearch(input);
  // The text typed when "Add by hand" was chosen, while its dialog is open
  const [addingText, setAddingText] = useState(null);
  // Set while the dialog is open: focus moving into it must not end the
  // row's editing, which would unmount this cell and the dialog with it
  const dialogOpenRef = useRef(false);

  const owned = securities.map((security) => ({ ...security, group: YOURS }));
  const results = matches
    .filter(
      (match) =>
        !securities.some((item) => item.securitySymbol === match.securitySymbol),
    )
    .map((match) => ({ ...match, group: SEARCH }));
  const selected =
    owned.find((security) => security.securityID === value) ??
    (added?.securityID === value ? added : null);

  const choose = async (option) => {
    if (option?.addByHand) {
      dialogOpenRef.current = true;
      setAddingText(option.text);
      return;
    }
    try {
      let securityID = option?.securityID;
      if (option && !securityID) {
        const security = await saveSecurity(option);
        setAdded(security);
        securityID = security.securityID;
        revalidate();
      }
      await apiRef.current.setEditCellValue({ id, field, value: securityID });
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
    }
  };

  const closeDialog = () => {
    dialogOpenRef.current = false;
    setAddingText(null);
  };

  return (
    <>
      <Autocomplete
        clearOnEscape
        onKeyDown={keepEnterInList}
        onBlur={(event) => {
          if (dialogOpenRef.current) event.stopPropagation();
        }}
        autoHighlight
        size="small"
        fullWidth
        value={selected}
        isOptionEqualToValue={(option, chosen) =>
          option.securitySymbol === chosen?.securitySymbol
        }
        onChange={(_event, option, reason) => {
          if (reason !== "blur") choose(option);
        }}
        onInputChange={(_event, text, reason) =>
          setInput(reason === "input" ? text : "")
        }
        loading={loading}
        // The search results are added after the typed text filtered the saved
        // ones; Yahoo's own ranking stays
        options={[...owned, ...results]}
        filterOptions={(options, params) => [
          ...filter(
            options.filter((option) => option.group === YOURS),
            params,
          ),
          ...options.filter((option) => option.group === SEARCH),
          // Yahoo found nothing, or is down: the last entry adds the typed text
          ...(params.inputValue.trim() && !loading && results.length === 0
            ? [
                {
                  addByHand: true,
                  text: params.inputValue.trim(),
                  securitySymbol: `add:${params.inputValue.trim()}`,
                  group: BY_HAND,
                },
              ]
            : []),
        ]}
        groupBy={(option) => option.group}
        getOptionKey={(option) => option.securitySymbol}
        getOptionLabel={(option) =>
          option.addByHand ? option.text : option.securitySymbol
        }
        slotProps={{
          listbox: { sx: { fontSize: "0.875rem" } },
          popper: { sx: { minWidth: 440 } },
        }}
        renderInput={(params) => (
          <AutocompleteEditTextField
            params={params}
            ariaLabel="Symbol"
            hasFocus={hasFocus}
            variant="standard"
            size="small"
            error={error}
          />
        )}
        renderOption={(props, option) => {
          const { key, ...optionProps } = props;
          if (option.addByHand)
            return (
              <li key={key} {...optionProps}>
                Add "{option.text}" by hand…
              </li>
            );
          return (
            <li key={key} {...optionProps}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Box component="span" sx={{ fontWeight: "bold" }}>
                  {option.securitySymbol}
                </Box>
                <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>
                  {option.securityName}
                </Box>
              </Box>
              <Box
                component="span"
                sx={{ color: "text.secondary", ml: 1, flexShrink: 0 }}
              >
                {option.securityCurrency}
              </Box>
            </li>
          );
        }}
        renderGroup={(params) => (
          <li key={params.key}>
            {params.group !== BY_HAND && (
              <GroupHeader>{params.group}</GroupHeader>
            )}
            <GroupItems>{params.children}</GroupItems>
          </li>
        )}
        sx={autocompleteEditCellSx}
      />
      {addingText !== null && (
        // A portal's events reach the row through React's tree: keep them from
        // ending the row's edit
        <Box
          onBlur={(event) => event.stopPropagation()}
          onFocus={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <AddSecurityDialog
            initialSymbol={addingText}
            onSaved={(security) => {
              setAdded(security);
              revalidate();
              apiRef.current.setEditCellValue({
                id,
                field,
                value: security.securityID,
              });
            }}
            onClose={closeDialog}
          />
        </Box>
      )}
    </>
  );
}
