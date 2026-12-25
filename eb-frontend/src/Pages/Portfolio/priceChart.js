// Pure helpers for a security's price chart (PriceChart.jsx): the change over
// the range, where the labels under it go, and a mark per buy and sale.
// `points` are `GET /api/portfolio/price-history`'s: `{ date, close }` a day,
// or `{ at, date, close }` (`at` its time) within the day. The chart places
// them by index, evenly, so nights, weekends and holidays leave no gap.
import { DateTime } from "luxon";

/** The newest price and its change since `base`, the close before the range */
export function priceChange(base, points) {
  const price = points.at(-1).close;
  const change = price - base.close;
  return { price, change, percent: change / base.close };
}

const isIntraday = (points) => points[0].at !== undefined;
const timeOf = (point) => DateTime.fromISO(point.at ?? point.date);

// The coarsest first: each a part of the date and how a label writes it
const DAY = { unit: "day", format: { month: "short", day: "numeric" } };
const DAILY_LABELS = [
  { unit: "year", format: { year: "numeric" } },
  { unit: "month", format: { month: "short" } },
  DAY,
];
const INTRADAY_LABELS = [DAY, { unit: "hour", format: { hour: "numeric" } }];
const LEAST_LABELS = 3;
const MOST_LABELS = 6;

/**
 * The labels under the chart, a `Map` of a point's index to its text: where
 * a new year starts, or a new month, day or hour when the range has too few
 * of those, thinned out to at most MOST_LABELS
 */
export function priceTicks(points) {
  const times = points.map(timeOf);
  let starts = [];
  let format = DAY.format;
  for (const label of isIntraday(points) ? INTRADAY_LABELS : DAILY_LABELS) {
    format = label.format;
    starts = times.flatMap((time, index) =>
      index > 0 && !time.hasSame(times[index - 1], label.unit) ? [index] : [],
    );
    if (starts.length >= LEAST_LABELS) break;
  }
  const every = Math.ceil(starts.length / MOST_LABELS);
  return new Map(
    starts
      .filter((_, place) => place % every === 0)
      .map((index) => [index, times[index].toLocaleString(format)]),
  );
}

/** A point's date in full, with its time within the day ("Dec 24, 2:35 PM") */
export const pointLabel = (point) =>
  timeOf(point).toLocaleString(
    point.at
      ? { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
      : DateTime.DATE_MED,
  );

/**
 * A mark per buy and sale of the security in the chart, on its price line:
 * `x` is the point's index. Within the day it is the last price before the
 * trade's time, or the day's first when the trade has none.
 */
export function priceMarks(activities, securityID, points) {
  return activities
    .filter(
      (row) =>
        row.securityID === securityID &&
        (row.activityType === "buy" || row.activityType === "sell"),
    )
    .flatMap((row) => {
      const first = points.findIndex(
        (point) => point.date === row.activityDate,
      );
      if (first === -1) return [];
      const filledAt = row.activityFillTime && Date.parse(row.activityFillTime);
      const before = filledAt
        ? points.findLastIndex(
            (point) =>
              point.date === row.activityDate &&
              Date.parse(point.at ?? point.date) <= filledAt,
          )
        : -1;
      const x = before === -1 ? first : before;
      return [{ ...row, x, y: points[x].close }];
    });
}
