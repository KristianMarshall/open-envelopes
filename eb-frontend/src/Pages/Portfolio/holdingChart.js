// Pure helpers for the holding view's chart (HoldingChart.jsx): the holding's
// points from `GET /api/portfolio/holding-history`, the shaded bands between
// its Value and Invested lines, and a mark per buy and sale.

/**
 * The holding's daily `{ date, value, cost }` from the history's
 * `value<ID>` and `cost<ID>`, from the first day it was held to the last
 * (a day in between when it wasn't has nulls, a gap in the lines)
 */
export function holdingPoints(history, securityID) {
  const valueKey = `value${securityID}`;
  const costKey = `cost${securityID}`;
  const first = history.findIndex((point) => valueKey in point);
  if (first === -1) return [];
  const last = history.findLastIndex((point) => valueKey in point);
  return history.slice(first, last + 1).map((point) => ({
    date: point.date,
    value: point[valueKey] ?? null,
    cost: point[costKey] ?? null,
  }));
}

/**
 * The areas between the Value line and the Invested line, each a polygon
 * (`points`, the value along the top then the cost back) that is either all
 * gain (`positive`) or all loss. A band ends where the lines cross (the
 * crossing worked out between the two days) and where either is unknown.
 * `points` are `{ x, value, cost }`, x a number (the time).
 */
export function gainBands(points) {
  const bands = [];
  let upper = [];
  let lower = [];
  let positive = null;
  let previous = null;
  const close = () => {
    if (upper.length > 1)
      bands.push({ positive, points: [...upper, ...lower.toReversed()] });
    upper = [];
    lower = [];
  };
  for (const point of points) {
    if (point.value == null || point.cost == null) {
      close();
      previous = null;
      continue;
    }
    const gap = point.value - point.cost;
    const isGain = gap >= 0;
    if (previous && isGain !== positive) {
      // Where the lines cross, between the previous day and this one
      const previousGap = previous.value - previous.cost;
      const t = previousGap / (previousGap - gap);
      const crossing = {
        x: previous.x + (point.x - previous.x) * t,
        y: previous.value + (point.value - previous.value) * t,
      };
      upper.push(crossing);
      lower.push(crossing);
      close();
      upper.push(crossing);
      lower.push(crossing);
    }
    positive = isGain;
    upper.push({ x: point.x, y: point.value });
    lower.push({ x: point.x, y: point.cost });
    previous = point;
  }
  close();
  return bands;
}

/**
 * A mark per buy and sale of the holding within the chart's points, on the
 * Value line (the Invested line while the value is unknown); none on a day
 * with neither. `activities` are the page's activities in view.
 */
export function tradeMarks(activities, securityID, points) {
  const byDate = new Map(points.map((point) => [point.date, point]));
  return activities
    .filter(
      (row) =>
        row.securityID === securityID &&
        (row.activityType === "buy" || row.activityType === "sell"),
    )
    .flatMap((row) => {
      const point = byDate.get(row.activityDate);
      const y = point?.value ?? point?.cost;
      return y == null ? [] : [{ ...row, y }];
    });
}
