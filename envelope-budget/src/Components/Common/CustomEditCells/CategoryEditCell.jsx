import { useGridApiContext } from "@mui/x-data-grid";
import { Autocomplete, TextField, createFilterOptions } from "@mui/material";
import { useLoaderData } from "react-router-dom";
import { GroupHeader, GroupItems } from "./AutocompleteGroups";

const filterOptions = createFilterOptions();

export function CategoryEditCell(props) {
  const { id, value, field, error } = props;
  const { categories, categoryMap, categoryGroupMap } = useLoaderData();
  const apiRef = useGridApiContext();

  const handleChange = async (value) => {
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
      autoHighlight
      fullWidth
      disableClearable
      value={categoryMap[value]}
      onChange={(e, value) => handleChange(value)}
      options={categories}
      groupBy={(option) => option.catGroupID}
      getOptionLabel={(option) => option.categoryName}
      getOptionKey={(option) => option.categoryID}
      renderInput={(params) => (
        <TextField {...params} error={error} label="Envelope" />
      )}
      renderGroup={(params) => (
        <li key={params.key}>
          <GroupHeader>
            {categoryGroupMap[params.group].catGroupName}
          </GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
      )}
      filterOptions={(options, params) =>
        filterOptions(options, params).filter(
          (option) => option.categoryDeleted !== 1
        )
      }
    />
  );
}
