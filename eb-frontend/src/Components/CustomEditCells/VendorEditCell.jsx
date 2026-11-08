import { useGridApiContext } from "#mui-x/dataGrid";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { useLoaderData, useRevalidator } from "react-router";
import { GroupHeader, GroupItems } from "./AutocompleteGroups";
import { fetchWrapper } from "../../utils/api";
import AutocompleteEditTextField from "./AutocompleteEditTextField";
import autocompleteEditCellSx from "./autocompleteEditCellSx";
import keepEnterInList from "./keepEnterInList";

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
  const { id, value, field, error, hasFocus } = props;
  const { vendorMap, vendors } = useLoaderData();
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
      onKeyDown={keepEnterInList}
      autoHighlight
      size="small"
      fullWidth
      // Not freeSolo: new vendors come from the "Add" option, and in freeSolo
      // Material UI makes Enter commit the typed text instead of the
      // highlighted option
      value={vendorMap[value] ?? null}
      isOptionEqualToValue={(option, value) =>
        option.vendorID === value?.vendorID
      }
      onChange={(e, value, reason) => handleChange(value, reason)}
      // A deleted vendor stays in the list for a transaction that has it
      options={vendors.filter(
        (vendor) => !vendor.vendorDeleted || vendor.vendorID === value,
      )}
      groupBy={(option) => {
        const firstChar = option?.vendorName?.trim()?.[0];
        if (!firstChar) return "Other";
        return /[0-9]/.test(firstChar) ? "0-9" : firstChar.toUpperCase();
      }}
      getOptionKey={(option) => option.vendorID}
      getOptionLabel={(option) => {
        // Add "xxx" option created dynamically
        if (option.inputValue) {
          return option.inputValue;
        }
        // Regular option
        return option.vendorName;
      }}
      renderInput={(params) => (
        <AutocompleteEditTextField
          params={params}
          ariaLabel="Vendor"
          hasFocus={hasFocus}
          htmlInputProps={{ spellCheck: true }}
          variant="standard"
          size="small"
          error={error}
        />
      )}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props;
        return (
          <li key={key} {...optionProps}>
            {option.vendorName}
          </li>
        );
      }}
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
            trimInputValue.toLowerCase() === option.vendorName.toLowerCase(),
        );
        if (trimInputValue !== "" && !isExisting) {
          filtered.push({
            inputValue,
            vendorName: `Add "${trimInputValue}"`,
          });
        }

        return filtered;
      }}
      sx={autocompleteEditCellSx}
      slotProps={{
        listbox: {
          sx: {
            fontSize: "0.875rem",
          },
        },
      }}
    />
  );
}
