import { TextField } from "@mui/material";

export default function AutocompleteEditTextField({
  params,
  ariaLabel,
  htmlInputProps = {},
  inputSlotProps = {},
  ...textFieldProps
}) {
  const {
    InputProps: autocompleteInputProps,
    InputLabelProps: autocompleteInputLabelProps,
    inputProps: autocompleteHtmlInputProps,
    ...autocompleteTextFieldProps
  } = params;

  return (
    <TextField
      {...autocompleteTextFieldProps}
      {...textFieldProps}
      slotProps={{
        input: {
          ...autocompleteInputProps,
          ...inputSlotProps,
        },
        inputLabel: autocompleteInputLabelProps,
        htmlInput: {
          ...autocompleteHtmlInputProps,
          ...htmlInputProps,
          "aria-label": ariaLabel,
        },
      }}
    />
  );
}
