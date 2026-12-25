// What the Portfolio's charts share: their colours (an account's, a
// holding's, the same in the value chart by holding as in the allocation
// donut) and the time ranges of the value charts.
import { DateTime } from "luxon";
import { shortDate } from "../../utils/common";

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

// The time ranges, and what a change over each is said to be in. `span` is a
// Luxon duration back from the page's date; YTD goes back to the last day of
// the year before.
const RANGES = {
  "1D": { phrase: "today" }, // the price chart's newest day (the server's)
  "1W": { span: { days: 7 }, phrase: "in the past week" },
  "1M": { span: { months: 1 }, phrase: "in the past month" },
  "3M": { span: { months: 3 }, phrase: "in the past 3 months" },
  "6M": { span: { months: 6 }, phrase: "in the past 6 months" },
  YTD: { phrase: "this year" },
  "1Y": { span: { years: 1 }, phrase: "in the past year" },
  "5Y": { span: { years: 5 }, phrase: "in the past 5 years" },
  All: { phrase: "in the past 5 years" }, // the most the history goes back
};
/** The charts of the portfolio's own value: a point a day */
export const VALUE_RANGES = ["1W", "1M", "3M", "6M", "YTD", "1Y", "All"];
export const DEFAULT_RANGE = "1Y";
/** A security's price chart (the server's PRICE_RANGES) */
export const PRICE_RANGES = ["1D", "1W", "1M", "3M", "6M", "YTD", "1Y", "5Y"];
export const DEFAULT_PRICE_RANGE = "1D";

/** "in the past month", or "from Nov 4 to Dec 4" for one that ended earlier */
export const rangePhrase = (range, start, end, today) =>
  end === today
    ? RANGES[range].phrase
    : `from ${shortDate(start)} to ${shortDate(end)}`;

/**
 * How a daily chart writes its dates: a day in the tooltip, and under the
 * chart the month, or the day when it covers less than four months
 */
export function dateLabels(points) {
  const days = DateTime.fromISO(points.at(-1)?.date).diff(
    DateTime.fromISO(points[0]?.date),
    "days",
  ).days;
  const tick =
    days < 120
      ? { month: "short", day: "numeric" }
      : { month: "short", year: "2-digit" };
  return (date, { location }) =>
    date.toLocaleDateString(
      undefined,
      location === "tick" ? tick : { dateStyle: "medium" },
    );
}

/** The first day of `range` as of `date` (yyyy-MM-dd), or null for All */
export function rangeStart(range, date) {
  const end = DateTime.fromISO(date);
  if (range === "YTD")
    return end.startOf("year").minus({ days: 1 }).toISODate();
  const { span } = RANGES[range];
  return span ? end.minus(span).toISODate() : null;
}

/** The points of `history` (`{ date }`) in the `range` that ends on `end` */
export function inRange(history, range, end) {
  const start = rangeStart(range, end) ?? "";
  return history.filter((point) => point.date >= start && point.date <= end);
}

/**
 * The end of the same range one step earlier (`direction` -1) or later (1):
 * a week for 1W, a weekday for 1D (the price chart knows the real trading
 * days once it has them), and for YTD the whole year before or after. Not
 * for All.
 */
export function stepEnd(range, end, direction) {
  const from = DateTime.fromISO(end);
  if (range === "YTD")
    return from.plus({ years: direction }).endOf("year").toISODate();
  if (range === "1D") {
    let day = from.plus({ days: direction });
    while (day.weekday > 5) day = day.plus({ days: direction });
    return day.toISODate();
  }
  const { span } = RANGES[range];
  return (direction < 0 ? from.minus(span) : from.plus(span)).toISODate();
}
