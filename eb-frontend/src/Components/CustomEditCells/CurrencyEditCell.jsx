import { useGridApiContext } from "#mui-x/dataGrid";
import {
  Box,
  InputAdornment,
  TextField,
  Tooltip,
  tooltipClasses,
} from "@mui/material";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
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

function getInputColour(value) {
  let result = value;
  if (result === "") return;
  if (result[0] === "=") {
    try {
      result = parser.parse(result.slice(1));
    } catch {
      return;
    }
  }
  return result > 0 ? "success.light" : result < 0 ? "error.light" : undefined;
}

export function CurrencyEditCell(props) {
  // PROTOTYPE: formulaMode passes "=" strings through to MUI's formula engine
  // instead of evaluating them here with fast-formula-parser
  const { id, value, field, error, hasFocus, formulaMode } = props;
  // const [inputMode, setInputMode] = useState("numeric"); // ["text", "numeric"]
  // 0 is a value (e.g. a paid-off balance), unlike null or ""
  const [currentValue, setCurrentValue] = useState(
    value || value === 0 ? value : "",
  );
  // PROTOTYPE: MUI seeds the edit value with the formula source after mount
  const [seededSource, setSeededSource] = useState(null);
  if (
    formulaMode &&
    typeof value === "string" &&
    value[0] === "=" &&
    value !== seededSource
  ) {
    setSeededSource(value);
    setCurrentValue(value);
  }
  // The formula's value, previewed in the tooltip
  const result = useMemo(() => {
    if (formulaMode || currentValue[0] !== "=") return null;
    try {
      return parser.parse(currentValue.slice(1));
    } catch {
      return null;
    }
  }, [currentValue]);
  const apiRef = useGridApiContext();
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasFocus) inputRef.current?.focus();
  }, [hasFocus]);

  const handleChange = useCallback(
    async (value) => {
      if (!formulaMode && currentValue[0] === "=") {
        try {
          value = parser.parse(value.slice(1));
        } catch {
          value = NaN;
        }
      }
      await apiRef.current.setEditCellValue({
        id,
        field,
        value,
      });
    },
    [apiRef, id, field, currentValue, formulaMode],
  );

  const handleKeyPress = useCallback(
    (event) => {
      switch (formulaMode ? "" : event.key) {
        case "=":
          event.preventDefault();
          if (currentValue[0] === "=")
            setCurrentValue(parser.parse(currentValue.slice(1)));
          else setCurrentValue("=" + currentValue.toString());
          break;
        case "Enter":
          handleChange(currentValue);
      }
      if (formulaMode && event.key === "Enter") handleChange(currentValue);
    },
    [currentValue, handleChange, formulaMode],
  );

  useEffect(() => {
    let input = inputRef.current;

    input.addEventListener("keydown", handleKeyPress);
    return () => {
      input.removeEventListener("keydown", handleKeyPress);
    };
  }, [handleKeyPress]);

  return (
    <>
      {/* TextField doesn't put the Tooltip's props on the element its ref
          reaches, so wrap it in an element that does */}
      <CurrencyTooltip
        open={result !== null && hasFocus}
        title={currencyFormatter.format(result)}
        placement="top"
        arrow
      >
        <Box sx={{ width: "100%" }}>
          <TextField
            autoComplete="off"
            variant="standard"
            size="small"
            value={currentValue}
            onBlur={(e) => handleChange(e.target.value)}
            onChange={(e) => setCurrentValue(e.target.value)}
            error={error}
            inputRef={inputRef}
            slotProps={{
              input: {
                disableUnderline: true,
                startAdornment: (
                  <InputAdornment position="start">$</InputAdornment>
                ),
                sx: {
                  "& .MuiInputBase-input": {
                    color: getInputColour(currentValue),
                    textAlign: "right",
                    paddingRight: "10px",
                    paddingTop: "5px",
                  },
                },
              },
              htmlInput: {
                "aria-label": "Amount",
                type: "text",
                inputMode: "numeric",
              },
            }}
            fullWidth
          />
        </Box>
      </CurrencyTooltip>
    </>
  );
}
