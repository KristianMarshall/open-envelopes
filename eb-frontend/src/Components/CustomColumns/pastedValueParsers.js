// `pastedValueParser`s for fill, Ctrl+D and paste in an editable grid.
//
// The grid serialises a cell with its `valueFormatter` ("Mon, Dec 19, 2022",
// "-$42.18", an envelope's name, "true") and hands that text to the column's
// `pastedValueParser`. Fill and paste skip `preProcessEditCellProps`, so a
// parser has to enforce the same rules as the column's edit cell, and return
// what the edit cell would produce. A parser returns `undefined` to leave the
// cell alone; it reports why with `rejectPastedValue` so the user hears about
// it (see `useGridBulkEdit`).
import { DateTime } from "luxon";
import { rejectPastedValue } from "../../utils/pasteRejections";

// How `dateColumn` shows a date; a fill hands the parser text in this format
export const DATE_DISPLAY_FORMAT = {
  weekday: "short",
  month: "short",
  day: "2-digit",
  year: "numeric",
};

const isBlank = (text) => String(text ?? "").trim() === "";

/**
 * A date column's value: a Luxon `DateTime` (what the date edit cell makes).
 * Accepts ISO `yyyy-MM-dd`, the column's display format, and the browser
 * locale's short and medium dates ("12/19/2022", "Dec 19, 2022"). A date like
 * "01/12/2022" is read the way the browser's locale reads it.
 */
export function datePastedValueParser(text, _row, colDef) {
  const trimmed = String(text ?? "").trim();
  if (trimmed === "") return rejectPastedValue(colDef, "is empty");
  const locale = DateTime.now().locale;
  const displayTokens = DateTime.parseFormatForOpts(DATE_DISPLAY_FORMAT, {
    locale,
  });
  for (const format of ["yyyy-MM-dd", displayTokens, "D", "DD"]) {
    const date = DateTime.fromFormat(trimmed, format, { locale });
    if (date.isValid) return date;
  }
  const iso = DateTime.fromISO(trimmed);
  return iso.isValid ? iso : rejectPastedValue(colDef, "is not a date");
}

/**
 * A currency column's value: a number rounded to cents, never 0 or NaN (the
 * rule of `currencyColumn`'s edit cell). Accepts "-$42.18", "1,234.50",
 * "(5.00)" and a unicode minus. Formulas ("=1+2") are not evaluated.
 */
export function currencyPastedValueParser(text, _row, colDef) {
  if (isBlank(text)) return rejectPastedValue(colDef, "is empty");
  let cleaned = String(text)
    .trim()
    .replace("−", "-")
    .replace(/[^\d.()-]/g, "");
  if (/^\(.*\)$/.test(cleaned)) cleaned = "-" + cleaned.slice(1, -1);
  const number = Math.round(Number(cleaned) * 100) / 100;
  if (cleaned === "" || !Number.isFinite(number))
    return rejectPastedValue(colDef, "is not a number");
  if (number === 0) return rejectPastedValue(colDef, "can't be 0");
  return number;
}

/**
 * A single-select column that stores an ID and shows a name (envelope,
 * account, vendor): matches the text, case-insensitively, against the options'
 * names or IDs and returns the ID. Options the edit cell doesn't offer
 * (`isAvailable(option)` false: deleted, closed) don't match.
 *
 * - `options`, `idField`, `nameField`: the column's value options
 * - `required`: an empty text is rejected (else it clears the value, to `null`)
 */
export function optionPastedValueParser({
  options,
  idField,
  nameField,
  required = false,
  isAvailable = () => true,
}) {
  return (text, _row, colDef) => {
    const wanted = String(text ?? "")
      .trim()
      .toLowerCase();
    if (wanted === "")
      return required ? rejectPastedValue(colDef, "is required") : null;
    const match = (options ?? []).find(
      (option) =>
        isAvailable(option) &&
        (String(option[idField]) === wanted ||
          String(option[nameField]).trim().toLowerCase() === wanted),
    );
    return match ? match[idField] : rejectPastedValue(colDef, "not found");
  };
}

const TRUE_TEXT = /^(true|1|yes|y|x|✓|✔)$/i;
const FALSE_TEXT = /^(false|0|no|n|-|)$/i;

/**
 * A boolean column stored as 0 and 1 (like the transactions' pending flag),
 * from "true/false", "1/0", "yes/no", "x". Pass `{ numeric: false }` for a
 * column that stores real booleans.
 */
export function booleanPastedValueParser({ numeric = true } = {}) {
  return (text, _row, colDef) => {
    const trimmed = String(text ?? "").trim();
    if (TRUE_TEXT.test(trimmed)) return numeric ? 1 : true;
    if (FALSE_TEXT.test(trimmed)) return numeric ? 0 : false;
    return rejectPastedValue(colDef, "is not yes or no");
  };
}

/** A free-text column: the text as is; an empty text clears the cell (`null`). */
export function textPastedValueParser(text) {
  const value = String(text ?? "");
  return value === "" ? null : value;
}
