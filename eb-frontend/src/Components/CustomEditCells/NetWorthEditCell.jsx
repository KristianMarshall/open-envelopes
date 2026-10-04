import { useGridApiContext } from "@mui/x-data-grid";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { useLoaderData, useRevalidator } from "react-router-dom";
import { GroupHeader, GroupItems } from "./AutocompleteGroups";
import { fetchWrapper } from "../../utils/api";
import AutocompleteEditTextField from "./AutocompleteEditTextField";

const filter = createFilterOptions({ trim: true });

async function createNetWorthCategory(newCategoryName) {
  const response = await fetchWrapper({
    method: "POST",
    url: "networth/category",
    body: {
      netWorthCatName: newCategoryName,
    },
  });

  return response.insertId;
}

export function NetWorthEditCell(props) {
  const { id, value, field, error, hasFocus } = props;
  const { netWorthCategoryMap, netWorthCategories } = useLoaderData();
  let revalidator = useRevalidator();
  const apiRef = useGridApiContext();

  const handleChange = async (netWorthCategory, reason) => {
    if (reason === "blur") return;

    let value = netWorthCategory?.netWorthCatID;

    if (netWorthCategory && netWorthCategory.inputValue) {
      value = await createNetWorthCategory(netWorthCategory.inputValue.trim());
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
      id="networth-category-autocomplete-select"
      size="small"
      //autoComplete
      //includeInputInList
      clearOnEscape
      autoHighlight
      fullWidth
      freeSolo
      clearOnBlur
      selectOnFocus
      value={netWorthCategoryMap[value] || ""}
      isOptionEqualToValue={(option, value) => {
        if (typeof value === "string") return option.netWorthCatName === value;
        return option.netWorthCatID === value?.netWorthCatID;
      }}
      onChange={(e, value, reason) => handleChange(value, reason)}
      options={netWorthCategories.filter(
        (netWorthCategory) => !netWorthCategory.netWorthCatDeleted,
      )}
      groupBy={(option) => {
        const firstChar = option?.netWorthCatName?.trim()?.[0];
        if (!firstChar) return "Other";
        return /[0-9]/.test(firstChar) ? "0-9" : firstChar.toUpperCase();
      }}
      getOptionKey={(option) => option.netWorthCatID}
      getOptionLabel={(option) => {
        if (typeof option === "string") {
          return option;
        }
        // Add "xxx" option created dynamically
        if (option.inputValue) {
          return option.inputValue;
        }
        // Regular option
        return option.netWorthCatName;
      }}
      renderInput={(params) => (
        <AutocompleteEditTextField
          params={params}
          ariaLabel="Category"
          hasFocus={hasFocus}
          htmlInputProps={{ spellCheck: true }}
          inputSlotProps={{ disableUnderline: true }}
          size="small"
          error={error}
          placeholder="Category"
          variant="standard"
          fullWidth
        />
      )}
      renderOption={(props, option) => {
        const { key, ...optionProps } = props;
        return (
          <li key={key} {...optionProps}>
            {option.netWorthCatName}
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
            trimInputValue.toLowerCase() ===
            option.netWorthCatName.toLowerCase(),
        );
        if (trimInputValue !== "" && !isExisting) {
          filtered.push({
            inputValue,
            netWorthCatName: `Add "${trimInputValue}"`,
          });
        }

        return filtered;
      }}
    />
  );
}
