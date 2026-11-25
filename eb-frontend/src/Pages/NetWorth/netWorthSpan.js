// The arithmetic behind the Net Worth chart's dragged span (MUI's brush):
// which month a pixel is over, what the span measures when the legend hides
// some items, and the change between the two ends of the drag. Pure, so it is unit-tested; NetWorthBrush.jsx draws it.

/**
 * The index of the month whose band holds pixel `x`, for a band axis of
 * `count` months drawn between `rangeStart` and `rangeEnd` (the bands share
 * the range equally, so padding doesn't move a month more than its gap).
 * A pixel outside the plot gives the first or last month.
 */
export function monthIndexAt(x, rangeStart, rangeEnd, count) {
  const index = Math.floor(
    ((x - rangeStart) / (rangeEnd - rangeStart)) * count,
  );
  return Math.min(Math.max(index, 0), count - 1);
}

/**
 * The months the span measures: the chart's rows as they are while every
 * item shows (or only the Net line does), else each month's `net` replaced by
 * the sum of the items still shown, so the span matches the bars on screen.
 * `keys` are the items' series keys (the rows' value fields), `hidden` the
 * series the legend hides ("net" among them or not).
 */
export function visibleMonths(months, keys, hidden) {
  const shown = keys.filter((key) => !hidden.includes(key));
  if (shown.length === keys.length || shown.length === 0) return months;
  return months.map((month) => ({
    date: month.date,
    net:
      Math.round(
        shown.reduce((total, key) => total + (month[key] ?? 0), 0) * 100,
      ) / 100,
  }));
}

/**
 * The change in `net` between two dragged-over months. `months` are the
 * chart's rows (`{ date, net }`, oldest first, `date` the label shown) and
 * the indexes are in either order. A month with no `net` value can't be an
 * end, so each end moves inward to the nearest month that has one; null when
 * that leaves fewer than two months. Deposits and the like don't exist here:
 * the change is just the later net minus the earlier.
 */
export function spanChange(months, indexA, indexB) {
  const [first, last] = indexA <= indexB ? [indexA, indexB] : [indexB, indexA];
  const has = (index) => months[index].net != null;
  let from = first;
  while (from <= last && !has(from)) from++;
  let to = last;
  while (to >= from && !has(to)) to--;
  if (to <= from) return null;
  const start = months[from].net;
  const end = months[to].net;
  return {
    fromIndex: from,
    toIndex: to,
    from: months[from].date,
    to: months[to].date,
    start,
    end,
    change: Math.round((end - start) * 100) / 100,
  };
}
