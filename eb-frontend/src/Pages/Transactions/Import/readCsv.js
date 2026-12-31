// Reads a bank's CSV file into rows of cells and finds its header row. The
// file stays in the browser.
import Papa from "papaparse";
import { LIMITS, limitError } from "../../../utils/limits";
import { parseFileAmount, parseFileDate } from "./cellValues";

/** The file's text: UTF-8, else Windows-1252 (accents in older bank files) */
export function decodeFile(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

const isDate = (cell) =>
  parseFileDate(cell, false) !== null || parseFileDate(cell, true) !== null;

// A transaction has a date and an amount
const isDataRow = (cells) =>
  cells.some(isDate) &&
  cells.some((cell) => !isDate(cell) && parseFileAmount(cell) !== null);

/**
 * @param {string} text - The file
 * @returns {{ header: string[] | null, rows: { line: number,
 *   cells: string[] }[] }} `header` is the column names, null for a file
 *   without them; lines above them (a bank's own heading) are left out. `line`
 *   is the row's place in the file, from 1
 * @throws {Error} When nothing in it looks like a transaction
 */
export function readCsv(text) {
  const { data } = Papa.parse(text.replace(/^\ufeff/, ""), {
    delimitersToGuess: [",", ";", "\t"],
  });
  const lines = data
    .map((cells, index) => ({
      line: index + 1,
      cells: cells.map((cell) => cell.trim()),
    }))
    .filter(({ cells }) => cells.some(Boolean));

  const first = lines.findIndex(({ cells }) => isDataRow(cells));
  if (first === -1)
    throw limitError(
      "No transactions were found in this file. It should be a CSV file from your bank, with a date and an amount on each line.",
      LIMITS.noTransactions,
    );
  const width = lines[first].cells.length;
  const above = lines[first - 1]?.cells;
  const isHeader =
    above && above.filter(Boolean).length >= 2 && above.length >= width - 1;
  const columns = isHeader ? Math.max(width, above.length) : width;
  // Every row gets the same number of cells
  const fit = (cells) =>
    Array.from({ length: columns }, (_, index) => cells[index] ?? "");
  return {
    header: isHeader ? fit(above) : null,
    rows: lines
      .slice(first)
      .map(({ line, cells }) => ({ line, cells: fit(cells) })),
  };
}
