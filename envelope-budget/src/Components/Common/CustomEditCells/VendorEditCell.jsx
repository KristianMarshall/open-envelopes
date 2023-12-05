import { useGridApiContext } from "@mui/x-data-grid";
import { TextField } from "@mui/material";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { useLoaderData, useRevalidator } from "react-router-dom";
import { GroupHeader, GroupItems } from ".";
import { fetchWrapper } from "../../../utils/api";

const filter = createFilterOptions();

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
  const { vendorMap, vendors } = useLoaderData();
  let revalidator = useRevalidator();
  const apiRef = useGridApiContext();

  const handleChange = async (vendor, reason) => {
    if (reason === "blur") return;

    let value = vendor.vendorID;

    if (vendor && vendor.inputValue) {
      value = await createVendor(vendor.inputValue);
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
      id="Autocomplete-select"
      //autoComplete //Don't seem to work?
      //includeInputInList //Don't seem to work?
      clearOnEscape
      autoHighlight
      autoSelect
      fullWidth
      freeSolo
      clearOnBlur
      selectOnFocus
      value={vendorMap[value]}
      onChange={(e, value, reason) => handleChange(value, reason)}
      options={vendors}
      groupBy={(option) => option.vendorName[0].toUpperCase()}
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
      renderInput={(params) => (
        <TextField {...params} error={error} label="Vendor" />
      )}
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
        // Suggest the creation of a new value
        const isExisting = options.some(
          (option) => inputValue === option.vendorName
        );
        if (inputValue !== "" && !isExisting) {
          filtered.push({
            inputValue,
            vendorName: `Add "${inputValue}"`,
          });
        }

        return filtered;
      }}
    />
  );
}
