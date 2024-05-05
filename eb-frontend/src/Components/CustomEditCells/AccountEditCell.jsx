import { useGridApiContext } from "@mui/x-data-grid";
import { Autocomplete, TextField } from "@mui/material";
import useProvidedState from "../../Hooks/useProvidedState";

export function AccountEditCell(props) {
  const { id, value, field, error } = props;
  const {
    transactions: { accountMap, accounts },
  } = useProvidedState();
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
      //autoComplete //Don't seem to work?
      //includeInputInList //Don't seem to work?
      clearOnEscape
      autoHighlight
      fullWidth
      disableClearable
      value={accountMap[value]}
      onChange={(e, value) => handleChange(value)}
      options={accounts.filter((account) => account.endTransactionID === null)}
      getOptionLabel={(option) => option.accountName}
      getOptionKey={(option) => option.accountID}
      renderInput={(params) => (
        <TextField {...params} error={error} label="Account" />
      )}
    />
  );
}
