import { TextField } from "@mui/material";
import { useEffect, useRef } from "react";

export default function AutocompleteEditTextField({
  params,
  ariaLabel,
  hasFocus,
  htmlInputProps = {},
  inputSlotProps = {},
  ...textFieldProps
}) {
  const inputRef = useRef(null);
  const {
    InputProps: autocompleteInputProps,
    InputLabelProps: autocompleteInputLabelProps,
    inputProps: autocompleteHtmlInputProps,
    ...autocompleteTextFieldProps
  } = params;

  useEffect(() => {
    if (hasFocus) inputRef.current?.focus();
  }, [hasFocus]);

  return (
    <TextField
      {...autocompleteTextFieldProps}
      {...textFieldProps}
      inputRef={inputRef}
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
