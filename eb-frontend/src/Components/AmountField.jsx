import { IconButton, InputAdornment, TextField } from "@mui/material";
import { Exposure } from "@mui/icons-material";
import { parseAmount } from "../utils/amount";
import { currencyFormatter } from "../utils/common";

/**
 * A text field for a money amount outside a grid, e.g. in `RowEditDialog`.
 * Formulas work, with their result as the helper text; a button flips the
 * sign (a phone's keyboard hides the minus). `value` is the typed text, so
 * keep it in state and read it with `parseAmount`.
 */
export default function AmountField({
  value,
  onChange,
  label = "Amount",
  error,
  helperText,
  ...textFieldProps
}) {
  const isFormula = value.trim()[0] === "=";
  const result = isFormula ? parseAmount(value) : NaN;
  const colour =
    parseAmount(value) > 0
      ? "success.light"
      : parseAmount(value) < 0
        ? "error.light"
        : undefined;

  return (
    <TextField
      {...textFieldProps}
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error}
      helperText={
        helperText ??
        (isFormula && !Number.isNaN(result)
          ? currencyFormatter.format(result)
          : undefined)
      }
      autoComplete="off"
      fullWidth
      slotProps={{
        input: {
          startAdornment: <InputAdornment position="start">$</InputAdornment>,
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                aria-label="Flip sign"
                edge="end"
                disabled={isFormula}
                onClick={() =>
                  onChange(value.startsWith("-") ? value.slice(1) : `-${value}`)
                }
              >
                <Exposure />
              </IconButton>
            </InputAdornment>
          ),
          sx: { color: colour },
        },
        htmlInput: { inputMode: "text" },
      }}
    />
  );
}
