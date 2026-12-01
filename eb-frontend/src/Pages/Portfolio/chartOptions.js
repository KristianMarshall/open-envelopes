// What the Portfolio's charts share: their colours (an account's, a
// holding's, the same in the value chart by holding as in the allocation
// donut) and the time ranges of the value charts.
import { DateTime } from "luxon";

const ACCOUNT_COLOURS = ["#4292c6", "#41ab5d", "#ef8a3c", "#9e6ad3"];
const HOLDING_COLOURS = [
  "#4292c6",
  "#41ab5d",
  "#ef8a3c",
  "#9e6ad3",
  "#e05d8a",
  "#d4b13f",
  "#5bc0be",
];
export const CASH_COLOUR = "#8c8c8c";
// The value chart's "Other" (the holdings past the first few)
export const OTHER_COLOUR = "#a1887f";

export const accountColour = (accountID) =>
  ACCOUNT_COLOURS[accountID % ACCOUNT_COLOURS.length];

/** A holding's colour by its place, largest value first (`rank` from 0) */
export const holdingColour = (rank) =>
  HOLDING_COLOURS[rank % HOLDING_COLOURS.length];

export const RANGES = [
  { value: "6M", months: 6 },
  { value: "1Y", months: 12 },
  { value: "All", months: null },
];
export const DEFAULT_RANGE = "1Y";

/** The points of `history` (`{ date }`) within `range` before `date` */
export function inRange(history, range, date) {
  const months = RANGES.find((option) => option.value === range)?.months;
  if (!months) return history;
  const start = DateTime.fromISO(date).minus({ months }).toISODate();
  return history.filter((point) => point.date >= start);
}
