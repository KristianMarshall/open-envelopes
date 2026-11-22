// The activity grid's Symbol cell, like the Vendor and Envelope cells: an
// autocomplete of the securities already saved and, as you type, matches from
// Yahoo Finance's search. Picking a match saves the security. The cell's
// value is the security's ID.
import { use, useState } from "react";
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
import { saveSecurity, useSecuritySearch } from "./securitySearch";

const YOURS = "Your securities";
const SEARCH = "From Yahoo Finance";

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

  return (
    <Autocomplete
      clearOnEscape
      onKeyDown={keepEnterInList}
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
      ]}
      groupBy={(option) => option.group}
      getOptionKey={(option) => option.securitySymbol}
      getOptionLabel={(option) => option.securitySymbol}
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
          <GroupHeader>{params.group}</GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
      )}
      sx={autocompleteEditCellSx}
    />
  );
}
