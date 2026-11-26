import { useGridApiContext } from "#mui-x/dataGrid";
import { Autocomplete, createFilterOptions } from "@mui/material";
import { useLoaderData } from "react-router";
import { GroupHeader, GroupItems } from "./AutocompleteGroups";
import AutocompleteEditTextField from "./AutocompleteEditTextField";
import autocompleteEditCellSx from "./autocompleteEditCellSx";
import keepEnterInList from "./keepEnterInList";

const filterOptions = createFilterOptions();

export function CategoryEditCell(props) {
  const { id, value, field, error, hasFocus } = props;
  const { categories, categoryMap, categoryGroupMap } = useLoaderData();
  const apiRef = useGridApiContext();

  const handleChange = async (value) => {
    // Escape clears the field (clearOnEscape); keep the value, and the grid
    // cancels the edit
    if (!value) return;
    await apiRef.current.setEditCellValue({
      id,
      field,
      value: value.categoryID,
    });
  };

  return (
    <Autocomplete
      id={`${field}-autocomplete-select`}
      //autoComplete //Don't seem to work?
      //includeInputInList //Don't seem to work?
      clearOnEscape
      onKeyDown={keepEnterInList}
      openOnFocus
      autoHighlight
      size="small"
      fullWidth
      disableClearable
      value={categoryMap[value] ?? null}
      isOptionEqualToValue={(option, value) =>
        option.categoryID === value?.categoryID
      }
      onChange={(e, value) => handleChange(value)}
      options={categories}
      groupBy={(option) => option.catGroupID}
      getOptionLabel={(option) => option.categoryName}
      getOptionKey={(option) => option.categoryID}
      renderInput={(params) => (
        <AutocompleteEditTextField
          params={params}
          ariaLabel="Envelope"
          hasFocus={hasFocus}
          variant="standard"
          size="small"
          error={error}
        />
      )}
      renderGroup={(params) => (
        <li key={params.key}>
          <GroupHeader>
            {categoryGroupMap[params.group]?.catGroupName}
          </GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
      )}
      filterOptions={(options, params) =>
        filterOptions(options, params).filter(
          (option) => option.categoryDeleted !== 1,
        )
      }
      sx={autocompleteEditCellSx}
    />
  );
}
