import { useGridApiContext } from "@mui/x-data-grid";
import { TextField } from "@mui/material";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { useRevalidator } from "react-router-dom";
import { GroupHeader, GroupItems } from "./AutocompleteGroups";
import { fetchWrapper } from "../../utils/api";
import useProvidedState from "../../Hooks/useProvidedState";

const filter = createFilterOptions({ trim: true });

async function createVendor(newVendorName) {
  const response = await fetchWrapper({
    method: "POST",
    url: "vendor",
    body: {
      vendorName: newVendorName,
    },
  });

  return response.insertId;
}

export function VendorEditCell(props) {
  const { id, value, field, error } = props;
  const {
    transactions: { vendorMap, vendors },
  } = useProvidedState();
  let revalidator = useRevalidator();
  const apiRef = useGridApiContext();

  const handleChange = async (vendor, reason) => {
    if (reason === "blur") return;

    let value = vendor?.vendorID;

    if (vendor && vendor.inputValue) {
      value = await createVendor(vendor.inputValue.trim());
      revalidator.revalidate();
    }
    await apiRef.current.setEditCellValue({
      id,
      field,
      value,
    });
  };

  return (
    <Autocomplete
      id="vendor-autocomplete-select"
      //autoComplete //Don't seem to work?
      //includeInputInList //Don't seem to work?
      clearOnEscape
      autoHighlight
      fullWidth
      freeSolo
      clearOnBlur
      selectOnFocus
      value={vendorMap[value] || ""}
      onChange={(e, value, reason) => handleChange(value, reason)}
      options={vendors.filter((vendor) => !vendor.vendorDeleted)}
      groupBy={(option) =>
        /[0-9]/.test(option.vendorName[0])
          ? "0-9"
          : option.vendorName[0].toUpperCase()
      }
      getOptionKey={(option) => option.vendorID}
      getOptionLabel={(option) => {
        if (typeof option === "string") {
          return option;
        }
        // Add "xxx" option created dynamically
        if (option.inputValue) {
          return option.inputValue;
        }
        // Regular option
        return option.vendorName;
      }}
      renderInput={(params) => {
        params.inputProps.spellCheck = true;
        return <TextField {...params} error={error} label="Vendor" />;
      }}
      renderOption={(props, option) => <li {...props}>{option.vendorName}</li>}
      renderGroup={(params) => (
        <li key={params.key}>
          <GroupHeader>{params.group}</GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
      )}
      filterOptions={(options, params) => {
        const filtered = filter(options, params);

        const { inputValue } = params;
        const trimInputValue = inputValue.trim();
        // Suggest the creation of a new value
        const isExisting = options.some(
          (option) =>
            trimInputValue.toLowerCase() === option.vendorName.toLowerCase()
        );
        if (trimInputValue !== "" && !isExisting) {
          filtered.push({
            inputValue,
            vendorName: `Add "${trimInputValue}"`,
          });
        }

        return filtered;
      }}
    />
  );
}
