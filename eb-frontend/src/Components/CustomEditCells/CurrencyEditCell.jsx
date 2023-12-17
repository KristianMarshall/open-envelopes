import { useGridApiContext } from "@mui/x-data-grid";
import { InputAdornment, TextField } from "@mui/material";

export function CurrencyEditCell(props) {
  const { id, value, field, error } = props;
  const apiRef = useGridApiContext();

  const handleChange = async (value) => {
    await apiRef.current.setEditCellValue({
      id,
      field,
      value: value.currentTarget.value,
    });
  };

  return (
    <TextField
      defaultValue={value}
      onBlur={handleChange}
      error={error}
      label="Currency Input"
      InputProps={{
        startAdornment: <InputAdornment position="start">$</InputAdornment>,
      }}
      inputProps={{
        type: "text",
        inputMode: "numeric",
      }}
      fullWidth
    />
  );
}
