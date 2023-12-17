import { useGridApiContext } from "@mui/x-data-grid";
import {
  InputAdornment,
  TextField,
  Tooltip,
  tooltipClasses,
} from "@mui/material";
import { useState, useEffect, useRef, useCallback } from "react";
import FormulaParser from "fast-formula-parser";
import { currencyFormatter } from "../../utils/common";
import { styled } from "@mui/system";

const parser = new FormulaParser();

const CurrencyTooltip = styled(({ className, ...props }) => (
  <Tooltip {...props} arrow classes={{ popper: className }} />
))(({ theme, title }) => ({
  [`& .${tooltipClasses.tooltip}`]: {
    fontSize: theme.typography.pxToRem(16),
    fontWeight: theme.typography.fontWeightBold,
    color: title.includes("-")
      ? theme.palette.error.light
      : theme.palette.success.light,
  },
}));

export function CurrencyEditCell(props) {
  const { id, value, field, error, hasFocus } = props;
  // const [inputMode, setInputMode] = useState("numeric"); // ["text", "numeric"]
  const [result, setResult] = useState(null);
  const [currentValue, setCurrentValue] = useState(value || "");
  const apiRef = useGridApiContext();
  const inputRef = useRef(null);

  const handleKeyPress = useCallback(
    (event) => {
      if (event.key === "=") {
        event.preventDefault();
        if (currentValue[0] === "=")
          setCurrentValue(parser.parse(currentValue.slice(1)));
        else setCurrentValue("=" + currentValue.toString());
      }
    },
    [currentValue, setCurrentValue]
  );

  useEffect(() => {
    let input = inputRef.current;

    input.addEventListener("keydown", handleKeyPress);
    return () => {
      input.removeEventListener("keydown", handleKeyPress);
    };
  }, [handleKeyPress]);

  const handleChange = async ({ currentTarget: { value } }) => {
    if (currentValue[0] === "=") {
      try {
        value = parser.parse(value.slice(1));
      } catch (e) {
        value = NaN;
      }
    }
    await apiRef.current.setEditCellValue({
      id,
      field,
      value,
    });
  };

  useEffect(() => {
    if (currentValue[0] === "=") {
      try {
        const result = parser.parse(currentValue.slice(1));
        setResult(result);
      } catch (e) {
        setResult(null);
      }
    }
  }, [currentValue]);

  return (
    <>
      <CurrencyTooltip
        open={result !== null && hasFocus && currentValue[0] === "="}
        title={currencyFormatter.format(result)}
        placement="top"
        arrow
      >
        <TextField
          autoComplete="off"
          value={currentValue}
          onBlur={handleChange}
          onChange={({ currentTarget: { value } }) => setCurrentValue(value)}
          error={error}
          label="Currency Input"
          InputProps={{
            startAdornment: <InputAdornment position="start">$</InputAdornment>,
          }}
          inputProps={{
            type: "text",
            inputMode: "numeric",
            ref: inputRef,
          }}
          fullWidth
        />
      </CurrencyTooltip>
    </>
  );
}
