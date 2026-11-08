import { use } from "react";
import { useGridApiContext } from "#mui-x/dataGrid";
import Autocomplete, { createFilterOptions } from "@mui/material/Autocomplete";
import { useLoaderData, useRevalidator } from "react-router";
import { GroupHeader, GroupItems } from "./AutocompleteGroups";
import { fetchWrapper } from "../../utils/api";
import { StateContext } from "../../Context";
import AutocompleteEditTextField from "./AutocompleteEditTextField";
import keepEnterInList from "./keepEnterInList";

const filter = createFilterOptions({ trim: true });

const typeGroups = { asset: "Assets", liability: "Liabilities" };
const typeNames = { asset: "an asset", liability: "a liability" };
const newItemGroup = "Create new";

async function createNetWorthCategory(newCategoryName, newCategoryType) {
  const response = await fetchWrapper({
    method: "POST",
    url: "networth/category",
    body: {
      netWorthCatName: newCategoryName,
      netWorthCatType: newCategoryType,
    },
  });

  return response.insertId;
}

export function NetWorthEditCell(props) {
  const { id, value, field, error, hasFocus } = props;
  const { netWorthCategoryMap, netWorthCategories } = useLoaderData();
  let revalidator = useRevalidator();
  const apiRef = useGridApiContext();
  const { setSnackbar } = use(StateContext);

  const handleChange = async (netWorthCategory, reason) => {
    if (reason === "blur") return;

    let value = netWorthCategory?.netWorthCatID;

    if (netWorthCategory && netWorthCategory.inputValue) {
      try {
        value = await createNetWorthCategory(
          netWorthCategory.inputValue.trim(),
          netWorthCategory.netWorthCatType,
        );
      } catch (error) {
        setSnackbar({ severity: "error", children: error.message });
        return;
      }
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
      onKeyDown={keepEnterInList}
      autoHighlight
      fullWidth
      // Not freeSolo: new items come from the "Create new" options, and in
      // freeSolo Material UI makes Enter commit the typed text instead of the
      // highlighted option
      value={netWorthCategoryMap[value] ?? null}
      isOptionEqualToValue={(option, value) =>
        option.netWorthCatID === value?.netWorthCatID
      }
      onChange={(e, value, reason) => handleChange(value, reason)}
      // Assets then liabilities, so that each group is contiguous. Hidden items
      // are left out unless the entry already belongs to one.
      options={netWorthCategories
        .filter(
          (netWorthCategory) =>
            !netWorthCategory.netWorthCatDeleted &&
            (!netWorthCategory.netWorthCatHidden ||
              netWorthCategory.netWorthCatID === value),
        )
        .sort(
          (a, b) =>
            (a.netWorthCatType === "liability") -
            (b.netWorthCatType === "liability"),
        )}
      groupBy={(option) =>
        option.inputValue ? newItemGroup : typeGroups[option.netWorthCatType]
      }
      getOptionKey={(option) =>
        option.netWorthCatID ?? `new-${option.netWorthCatType}`
      }
      getOptionLabel={(option) => {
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
          ariaLabel="Item"
          hasFocus={hasFocus}
          htmlInputProps={{ spellCheck: true }}
          inputSlotProps={{ disableUnderline: true }}
          size="small"
          error={error}
          placeholder="Asset or liability"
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
        // Suggest the creation of a new value, as an asset or a liability
        const isExisting = options.some(
          (option) =>
            trimInputValue.toLowerCase() ===
            option.netWorthCatName.toLowerCase(),
        );
        if (trimInputValue !== "" && !isExisting) {
          for (const type of Object.keys(typeGroups))
            filtered.push({
              inputValue: trimInputValue,
              netWorthCatType: type,
              netWorthCatName: `"${trimInputValue}" as ${typeNames[type]}`,
            });
        }

        return filtered;
      }}
    />
  );
}
