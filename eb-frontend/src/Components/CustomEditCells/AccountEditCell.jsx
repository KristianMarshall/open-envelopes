import { useGridApiContext } from "@mui/x-data-grid";
import { Autocomplete } from "@mui/material";
import { useLoaderData } from "react-router";
import AutocompleteEditTextField from "./AutocompleteEditTextField";
import autocompleteEditCellSx from "./autocompleteEditCellSx";

export function AccountEditCell(props) {
  const { id, value, field, error, hasFocus } = props;
  const { accountMap, accounts } = useLoaderData();
  const apiRef = useGridApiContext();

  const handleChange = async (value) => {
    await apiRef.current.setEditCellValue({
      id,
      field,
      value: value.accountID,
    });
  };

  return (
    <Autocomplete
      id="account-autocomplete-select"
      size="small"
      //autoComplete //Don't seem to work?
      //includeInputInList //Don't seem to work?
      clearOnEscape
      autoHighlight
      fullWidth
      disableClearable
      value={accountMap[value] ?? null}
      isOptionEqualToValue={(option, value) =>
        option.accountID === value?.accountID
      }
      onChange={(e, value) => handleChange(value)}
      options={accounts.filter((account) => account.endTransactionID === null)}
      getOptionLabel={(option) => option.accountName}
      getOptionKey={(option) => option.accountID}
      renderInput={(params) => (
        <AutocompleteEditTextField
          params={params}
          ariaLabel="Account"
          hasFocus={hasFocus}
          variant="standard"
          size="small"
          error={error}
        />
      )}
      sx={autocompleteEditCellSx}
    />
  );
}
