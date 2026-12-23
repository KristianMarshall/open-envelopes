import {
  Alert,
  Box,
  FormControlLabel,
  MenuItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { FIELDS, isComplete } from "./guessColumns";
import { isNumericDate, parseFileDate } from "./cellValues";
import { dayText, errorsText } from "./importText";

const SAMPLE_ROWS = 6;
// A file can have more than one description; anything else is one column's
const MANY = ["description", "ignore"];

/** Says what each of the file's columns is, when the guess was wrong. */
export default function ColumnsScreen({ parsed, choices, errors, onChange }) {
  const { header, rows } = parsed;
  const { columns, dayFirst, swap } = choices;
  const fileColumns = columns.map((field, index) => ({
    field,
    index,
    name: header?.[index],
  }));
  const sample = rows.slice(0, SAMPLE_ROWS);
  const dateCell = rows[0].cells[columns.indexOf("date")] ?? "";

  const setColumn = (column, field) =>
    onChange({
      ...choices,
      columns: columns.map((current, index) => {
        if (index === column) return field;
        return current === field && !MANY.includes(field) ? "ignore" : current;
      }),
    });

  return (
    <>
      {!isComplete(choices) && (
        <Alert severity="info">
          Say which column is the date, and which is the amount (or the money
          out and the money in).
        </Alert>
      )}
      {isComplete(choices) && errors.length > 0 && (
        <Alert severity="warning">{errorsText(errors)}</Alert>
      )}
      <TableContainer
        sx={{ border: 1, borderColor: "divider", borderRadius: 1 }}
      >
        <Table size="small">
          <TableHead>
            <TableRow>
              {fileColumns.map(({ field, index, name }) => (
                <TableCell key={index} sx={{ minWidth: 148, py: 1.5 }}>
                  <TextField
                    select
                    fullWidth
                    size="small"
                    value={field}
                    onChange={(event) => setColumn(index, event.target.value)}
                    slotProps={{
                      htmlInput: {
                        "aria-label": `What ${name || `column ${index + 1}`} is`,
                      },
                    }}
                  >
                    {FIELDS.map(({ id, label }) => (
                      <MenuItem key={id} value={id}>
                        {label}
                      </MenuItem>
                    ))}
                  </TextField>
                </TableCell>
              ))}
            </TableRow>
            {header && (
              <TableRow>
                {fileColumns.map(({ index, name }) => (
                  <TableCell key={index} sx={{ color: "text.secondary" }}>
                    {name}
                  </TableCell>
                ))}
              </TableRow>
            )}
          </TableHead>
          <TableBody>
            {sample.map(({ line, cells }) => (
              <TableRow key={line}>
                {fileColumns.map(({ field, index }) => (
                  <TableCell
                    key={index}
                    sx={{
                      whiteSpace: "nowrap",
                      color: field === "ignore" ? "text.disabled" : undefined,
                    }}
                  >
                    {cells[index]}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          gap: 3,
          alignItems: "flex-start",
        }}
      >
        {isNumericDate(dateCell) && (
          <TextField
            select
            label="How dates are written"
            value={dayFirst ? "day" : "month"}
            onChange={(event) =>
              onChange({ ...choices, dayFirst: event.target.value === "day" })
            }
            helperText={dateHelp(dateCell, dayFirst)}
            sx={{ width: 280 }}
          >
            <MenuItem value="month">Month first</MenuItem>
            <MenuItem value="day">Day first</MenuItem>
          </TextField>
        )}
        <Box>
          <FormControlLabel
            control={
              <Switch
                checked={swap}
                onChange={(event) =>
                  onChange({ ...choices, swap: event.target.checked })
                }
              />
            }
            label="Swap money in and out"
          />
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            For cards that list purchases as positive.
          </Typography>
        </Box>
      </Box>
    </>
  );
}

function dateHelp(cell, dayFirst) {
  const date = parseFileDate(cell, dayFirst);
  return date
    ? `${cell} is ${dayText(date)}`
    : `${cell} can't be read this way`;
}
