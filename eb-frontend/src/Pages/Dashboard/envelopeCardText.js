import { DateTime } from "luxon";
import { formatMoney, leftText } from "../../utils/common";

const AVAILABLE_TO_BUDGET = 1;
const money = (value) => formatMoney(value || 0);

/**
 * What an envelope's list view card says for the month on the Dashboard:
 *
 * - `amount`: what is left, or how much it is over. Available to Budget has
 *   just its balance.
 * - `details`: what was spent (or received). Available to Budget shows the
 *   month's income and what was budgeted out of it.
 *
 * @param {object} row - A row of the dashboard loader
 * @param {string} when - The month in words (see `monthInWords`)
 * @returns {{ title: string, amount: string, details: string }}
 */
export function envelopeCardText(row, when) {
  const activity = row.Activity || 0;

  if (row.categoryID === AVAILABLE_TO_BUDGET)
    return {
      title: row.Envelope,
      amount: money(row.Balance),
      details: `Income ${money(activity)} · Budgeted ${money(-(row["Total Budgeted"] || 0))}`,
    };

  return {
    title: row.Envelope,
    amount: leftText(row.Balance || 0),
    details:
      activity > 0
        ? `Received ${money(activity)} ${when}`
        : activity < 0
          ? `Spent ${money(-activity)} ${when}`
          : `Nothing spent ${when}`,
  };
}

/**
 * How much of the money an envelope had this month is still there, 0 to 1.
 * Null when that says nothing: a heading, Available to Budget, an overspent
 * envelope, and one with no money and nothing spent.
 */
export function shareLeft(row) {
  const left = row.Balance || 0;
  const had = left + Math.max(-(row.Activity || 0), 0);
  if (row.header || !(row.categoryID > AVAILABLE_TO_BUDGET)) return null;
  return left < 0 || had <= 0 ? null : left / had;
}

/** Whether the Dashboard's month (its `endDate`) is the one today is in */
export const isThisMonth = (endDate) =>
  DateTime.fromISO(endDate).hasSame(DateTime.now(), "month");

/** The Dashboard's month in a sentence: "this month", "in November 2022" */
export function monthInWords(endDate) {
  if (isThisMonth(endDate)) return "this month";
  return `in ${DateTime.fromISO(endDate).toLocaleString({ month: "long", year: "numeric" })}`;
}

/**
 * Adds each group's total balance to its header row (`groupBalance`), for the
 * list view's group headings. Rows are the loader's: a header row, then its
 * envelopes.
 */
export function withGroupBalances(rows) {
  let header = null;
  for (const row of rows) {
    if (row.header) {
      header = row;
      header.groupBalance = 0;
    } else if (header) header.groupBalance += row.Balance || 0;
  }
  return rows;
}
