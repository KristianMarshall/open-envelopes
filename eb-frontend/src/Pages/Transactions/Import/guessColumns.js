// Guesses what each column of a bank's file is, from its name or, in a file
// without names, from its values. The guess is `choices`, which the "Fix the
// columns" screen changes and an import remembers:
//   - columns: a field per column (FIELDS)
//   - dayFirst: 31/12/2026 rather than 12/31/2026
//   - swap: money in and out are the other way round (many cards list
//     purchases as positive)
import { DateTime } from "luxon";
import { isNumericDate, parseFileAmount, parseFileDate } from "./cellValues";

export const FIELDS = [
  { id: "date", label: "Date" },
  { id: "description", label: "Description" },
  { id: "moneyOut", label: "Money out" },
  { id: "moneyIn", label: "Money in" },
  { id: "amount", label: "Amount" },
  { id: "balance", label: "Balance" },
  { id: "vendor", label: "Vendor" },
  { id: "envelope", label: "Envelope" },
  { id: "ignore", label: "Ignore" },
];

const AMOUNTS = ["moneyOut", "moneyIn", "amount"];

/** Whether the choices are enough to read transactions with */
export const isComplete = ({ columns }) =>
  columns.includes("date") && AMOUNTS.some((field) => columns.includes(field));

// What a column holds: "date", "money", "text" or "empty"
export function columnKind(rows, column) {
  const values = rows.map(({ cells }) => cells[column]).filter(Boolean);
  if (values.length === 0) return "empty";
  // Not all: a line may be one that can't be read
  const most = (check) => values.filter(check).length >= values.length * 0.6;
  if (most((v) => (parseFileDate(v, false) ?? parseFileDate(v, true)) !== null))
    return "date";
  // An account or card number is digits too, but has no cents and is long
  if (most((v) => parseFileAmount(v) !== null && !/^\d{7,}$/.test(v)))
    return "money";
  return "text";
}

// By name, first match wins. A field in `once` is only used for one column.
const NAMES = [
  { field: "date", once: true, name: /\bdate\b/i, kinds: ["date"] },
  { field: "balance", once: true, name: /balance/i, kinds: ["money"] },
  {
    field: "moneyOut",
    once: true,
    name: /withdraw|debit|outflow|(money|paid) out|spent/i,
    kinds: ["money", "empty"],
  },
  {
    field: "moneyIn",
    once: true,
    name: /deposit|credit|inflow|(money|paid) in\b/i,
    kinds: ["money", "empty"],
  },
  {
    field: "amount",
    once: true,
    name: /amount|value|\bcad\b/i,
    kinds: ["money"],
  },
  {
    field: "vendor",
    once: true,
    name: /^(payee|merchant|vendor)\b/i,
    kinds: ["text"],
  },
  {
    field: "envelope",
    once: true,
    name: /^(category|envelope)$/i,
    kinds: ["text"],
  },
  {
    field: "description",
    name: /desc|memo|detail|narrat|name|note|particular/i,
    kinds: ["text", "money"],
  },
];

function columnsFromNames(header, kinds) {
  const columns = header.map(() => "ignore");
  // "Transaction Date" rather than "Posting Date", whichever is first
  const dates = header.flatMap((name, index) =>
    kinds[index] === "date" ? [index] : [],
  );
  const date =
    dates.find((index) => /trans/i.test(header[index])) ??
    dates.find((index) => !/post|effective/i.test(header[index])) ??
    dates[0];
  if (date !== undefined) columns[date] = "date";

  for (const { field, once, name, kinds: fits } of NAMES) {
    if (field === "date") continue;
    for (const [index, title] of header.entries()) {
      if (columns[index] !== "ignore" || !name.test(title)) continue;
      if (!fits.includes(kinds[index])) continue;
      if (once && columns.includes(field)) break;
      columns[index] = field;
    }
  }
  // One signed amount is all there is to read when there are both
  if (columns.includes("moneyOut") || columns.includes("moneyIn"))
    return columns.map((field) => (field === "amount" ? "ignore" : field));
  return columns;
}

function columnsFromValues(rows, kinds) {
  const columns = kinds.map(() => "ignore");
  const date = kinds.indexOf("date");
  if (date !== -1) columns[date] = "date";

  const filled = (index) => rows.filter(({ cells }) => cells[index]).length;
  const money = kinds.flatMap((kind, index) =>
    kind === "money" ? [index] : [],
  );
  // Out and in: two columns that are never both filled
  const [out, moneyIn] =
    money
      .flatMap((a, position) => money.slice(position + 1).map((b) => [a, b]))
      .find(([a, b]) => rows.every(({ cells }) => !cells[a] || !cells[b])) ??
    [];
  if (moneyIn !== undefined) {
    columns[out] = "moneyOut";
    columns[moneyIn] = "moneyIn";
  } else if (money.length > 0) columns[money[0]] = "amount";
  // A balance is on every row, after the amounts
  const balance = money.findLast(
    (index) => columns[index] === "ignore" && filled(index) === rows.length,
  );
  if (balance !== undefined) columns[balance] = "balance";

  // The description is the column with the most different texts
  const variety = (index) =>
    new Set(rows.map(({ cells }) => cells[index])).size;
  const [description] = kinds
    .flatMap((kind, index) => (kind === "text" ? [index] : []))
    .sort((a, b) => variety(b) - variety(a) || a - b);
  if (description !== undefined) columns[description] = "description";
  return columns;
}

const isSorted = (dates) =>
  dates.every((date, i) => i === 0 || dates[i - 1] <= date) ||
  dates.every((date, i) => i === 0 || dates[i - 1] >= date);

// Whether 01/02/2026 is 1 February. `unsure` when both ways of reading the
// dates make sense for the whole file.
function guessDayFirst(rows, column, today) {
  const cells = rows.map((row) => row.cells[column]).filter(isNumericDate);
  if (cells.length === 0) return { dayFirst: false, unsure: false };
  const [monthFirst, dayFirst] = [false, true].map((first) => {
    const dates = cells.map((cell) => parseFileDate(cell, first));
    return {
      dates,
      fits: dates.every((date) => date !== null && date <= today),
      sorted: isSorted(dates),
    };
  });
  if (monthFirst.fits !== dayFirst.fits)
    return { dayFirst: dayFirst.fits, unsure: false };
  // A bank lists its transactions in order
  if (monthFirst.sorted !== dayFirst.sorted)
    return { dayFirst: dayFirst.sorted, unsure: false };
  const same = monthFirst.dates.every((date, i) => date === dayFirst.dates[i]);
  return { dayFirst: false, unsure: !same };
}

/**
 * @param {{ header: string[] | null, rows: object[] }} file - From readCsv
 * @param {string} [today] - yyyy-MM-dd; no transaction is after tomorrow
 * @returns {{ choices: object, unsure: boolean }} `unsure` when the user has
 *   to look: a needed column wasn't found, or the dates can be read two ways
 */
export function guessColumns(
  { header, rows },
  today = DateTime.now().plus({ days: 1 }).toISODate(),
) {
  const kinds = rows[0].cells.map((_, index) => columnKind(rows, index));
  let columns = header ? columnsFromNames(header, kinds) : [];
  if (!isComplete({ columns })) columns = columnsFromValues(rows, kinds);
  const date = guessDayFirst(rows, columns.indexOf("date"), today);
  const choices = { columns, dayFirst: date.dayFirst, swap: false };

  // Most transactions are spending, so mostly positive amounts are a card's
  const amount = columns.indexOf("amount");
  if (amount !== -1 && rows.length >= 5) {
    const positive = rows.filter(
      ({ cells }) => parseFileAmount(cells[amount]) > 0,
    );
    choices.swap = positive.length >= rows.length * 0.8;
  }
  return { choices, unsure: date.unsure || !isComplete(choices) };
}
