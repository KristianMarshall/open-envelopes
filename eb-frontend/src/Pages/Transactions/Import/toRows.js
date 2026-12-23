// Turns a bank file's rows into transactions, as the chosen columns say, and
// reads the balance its last transaction left. Pure.
import { hasDecimalComma, parseFileAmount, parseFileDate } from "./cellValues";

const cents = (amount) => Math.round(amount * 100) / 100;

/**
 * @param {object[]} fileRows - From readCsv
 * @param {object} choices - From guessColumns
 * @returns {{ rows: { line, date, amount, memo, vendorName, envelopeName,
 *   balance }[], errors: { line: number, text: string }[] }}
 *   `errors` are the lines that can't be read; those without an amount are
 *   left out
 */
export function toRows(fileRows, { columns, dayFirst, swap }) {
  const rows = [];
  const errors = [];

  for (const { line, cells } of fileRows) {
    const cell = (field) => cells[columns.indexOf(field)] ?? "";
    const text = (field) =>
      cells
        .filter((value, index) => value && columns[index] === field)
        .join(" ")
        .replace(/\s+/g, " ")
        .slice(0, 255);

    const date = parseFileDate(cell("date"), dayFirst);
    if (!date) {
      errors.push({ line, text: `the date "${cell("date")}"` });
      continue;
    }

    const amountCells = ["amount", "moneyOut", "moneyIn"].map(cell);
    const bad = amountCells.find(
      (value) => value && parseFileAmount(value) === null,
    );
    if (bad !== undefined) {
      errors.push({
        line,
        text: hasDecimalComma(bad)
          ? `the amount "${bad}" (a comma for cents can't be read yet)`
          : `the amount "${bad}"`,
      });
      continue;
    }
    const [signed, out, moneyIn] = amountCells.map(
      (value) => parseFileAmount(value) ?? 0,
    );
    // Some banks write money out as negative in its own column too
    const amount = cents(
      (signed - Math.abs(out) + Math.abs(moneyIn)) * (swap ? -1 : 1),
    );
    if (amount === 0) continue;
    rows.push({
      line,
      date,
      amount,
      memo: text("description"),
      vendorName: text("vendor"),
      envelopeName: text("envelope"),
      balance: parseFileAmount(cell("balance")),
    });
  }
  return { rows, errors };
}

/**
 * The account's balance after the file's last transaction and before its
 * first, from its balance column. A card's file may count what is owed as
 * positive, which shows in how the balance moves with the amounts.
 *
 * @returns {{ closing: number, opening: number } | null} null without a
 *   balance column, or when it doesn't move with the amounts
 */
export function fileBalance(rows) {
  if (rows.length === 0) return null;
  const add = (total, row) => total + row.amount;
  // Whether each balance is the one before it plus its amount (times `sign`)
  const moves = (ordered, sign) => {
    const steps = ordered
      .slice(1)
      .map((row, index) => [ordered[index].balance, row]);
    return steps.filter(
      ([before, row]) =>
        before !== null &&
        row.balance !== null &&
        cents(row.balance - before) === cents(row.amount * sign),
    ).length;
  };
  const newestFirst = [...rows].reverse();
  const readings = [
    { ordered: rows, sign: 1 },
    { ordered: newestFirst, sign: 1 },
    { ordered: rows, sign: -1 },
    { ordered: newestFirst, sign: -1 },
  ].map((reading) => ({
    ...reading,
    fits: moves(reading.ordered, reading.sign),
  }));
  const best = readings.reduce((a, b) => (b.fits > a.fits ? b : a));
  // A few gaps are fine (rows that couldn't be read), a column that isn't a
  // balance isn't
  if (best.fits < (rows.length - 1) * 0.8) return null;
  const last = best.ordered.at(-1);
  if (last.balance === null) return null;
  const closing = cents(last.balance * best.sign);
  return { closing, opening: cents(closing - rows.reduce(add, 0)) };
}
