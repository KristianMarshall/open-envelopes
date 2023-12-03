import { useGridApiContext } from "@mui/x-data-grid";
import { Autocomplete, TextField } from "@mui/material";
import { darken, lighten, styled } from "@mui/system";
import { useLoaderData } from "react-router-dom";

const GroupHeader = styled("div")(({ theme }) => ({
  position: "sticky",
  top: "-8px",
  padding: "4px 10px",
  color: theme.palette.primary.main,
  backgroundColor:
    theme.palette.mode === "light"
      ? lighten(theme.palette.primary.light, 0.85)
      : darken(theme.palette.primary.main, 0.8),
}));

const GroupItems = styled("ul")({
  padding: 0,
});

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
      id="Autocomplete-select"
      //autoComplete //Don't seem to work?
      //includeInputInList //Don't seem to work?
      clearOnEscape
      autoHighlight
      autoSelect
      fullWidth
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
    />
  );
}
