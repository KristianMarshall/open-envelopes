// Pure helpers that turn the API's snapshot (`GET /api/portfolio`) into what
// the Portfolio page shows. A value the API couldn't work out (a missing
// price, a CAD amount not booked yet) is null, and a total over it is null
// too: the page shows a dash and says the figures are incomplete, never $0.
// It also words the note about a split Yahoo lists that has no Split
// activity (the snapshot's `splitHints`) and fills in the Split it offers,
// adds up one holding over the accounts in view (the holding view), and
// builds the value chart's series by holding.
import { shortDate } from "../../utils/common";

const toCents = (value) => Math.round(value * 100);

/** What is missing when a figure isn't known, for the page's note */
export function incompleteReasons(holdingRows, activities, date) {
  const reasons = [];
  if (holdingRows.some((row) => row.value == null))
    reasons.push("a saved price or exchange rate is missing");
  // Only activities saved before every one had an amount; saving one again
  // works its amount out. A split has no amount.
  const noAmount = activities.some(
    (row) =>
      row.activityDate <= date &&
      row.activityAmount == null &&
      row.activityType !== "split",
  );
  if (noAmount) reasons.push("some activities have no CAD amount");
  return reasons;
}

/**
 * The note about a split Yahoo lists that an account has no Split for:
 * "Yahoo lists a 4-for-1 split of AAPL on Aug 31, 2020, and TFSA has no
 * Split for it. ..."
 */
export function splitHintText(hint, accountName) {
  const ratio = `${hint.splitNew}-for-${hint.splitOld}`;
  return (
    `Yahoo lists a ${ratio} split of ${hint.symbol} on ${shortDate(hint.splitDate)}, ` +
    `and ${accountName} has no Split for it. Its value is off from that date until you add it.`
  );
}

/** The Split activity a hint offers to add, for the user to check and save */
export const splitRowOf = (hint) => ({
  portfolioAccountID: hint.portfolioAccountID,
  activityDate: hint.splitDate,
  activityType: "split",
  securityID: hint.securityID,
  activitySplitNew: hint.splitNew,
  activitySplitOld: hint.splitOld,
});

/**
 * Whether two URLs of the page differ in nothing but what is shown: the
 * `tab` and `holding` parameters (the snapshot is the same)
 */
export function onlyViewChanged(currentUrl, nextUrl) {
  const withoutView = (url) => {
    const params = new URLSearchParams(url.search);
    params.delete("tab");
    params.delete("holding");
    return `${url.pathname}?${params}`;
  };
  return (
    currentUrl.search !== nextUrl.search &&
    withoutView(currentUrl) === withoutView(nextUrl)
  );
}

/**
 * The page's search parameters with a holding's view open (`securityID`), or
 * closed (null); the account stays, the tab goes
 */
export function holdingSearch(params, securityID) {
  const next = new URLSearchParams(params);
  next.delete("tab");
  if (securityID == null) next.delete("holding");
  else next.set("holding", securityID);
  return `?${next}`;
}

/** The sum of `field` over `rows`, or null when any row's value is null */
export function sumOrNull(rows, field) {
  if (rows.some((row) => row[field] == null)) return null;
  return rows.reduce((cents, row) => cents + toCents(row[field]), 0) / 100;
}

/** An account's cash with the cash booked later (pending) */
const cashWithPending = (account) =>
  (toCents(account.cash) + toCents(account.pendingCash)) / 100;

/**
 * The holdings grid's rows: a row per security per account (largest first),
 * then a Cash row per account that has any, whose value includes its pending
 * cash so the rows add up to the account's value.
 */
export function holdingRowsOf(accounts, holdings) {
  const securityRows = holdings
    .map((holding) => ({
      ...holding,
      rowID: `${holding.portfolioAccountID}:${holding.securityID}`,
      dayChangePct:
        holding.today != null && holding.value != null
          ? holding.today / (holding.value - holding.today)
          : null,
    }))
    // A holding with no value yet goes last
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));

  const cashRows = accounts
    .filter((account) => account.cash !== 0 || account.pendingCash !== 0)
    .map((account) => ({
      rowID: `${account.portfolioAccountID}:cash`,
      portfolioAccountID: account.portfolioAccountID,
      symbol: "Cash",
      isCash: true,
      pendingCash: account.pendingCash,
      value: cashWithPending(account),
    }));
  return [...securityRows, ...cashRows];
}

/** The holdings grid's total row (value and unrealized gain of its rows) */
export const totalRowOf = (rows) => ({
  rowID: "total",
  isTotal: true,
  value: sumOrNull(rows, "value"),
  gain: sumOrNull(
    rows.filter((row) => !row.isCash),
    "gain",
  ),
});

/**
 * What the money is in, for the allocation chart: a slice per security (all
 * accounts together, largest first; `id` its symbol) and one for cash. Null
 * when a holding has no value yet, since the slices wouldn't add up to the
 * total.
 */
export function allocationSlices(rows) {
  if (rows.some((row) => row.value == null)) return null;
  const bySecurity = new Map();
  let cash = 0;
  for (const row of rows) {
    if (row.isCash) cash += toCents(row.value);
    else {
      const slice = bySecurity.get(row.securityID) ?? {
        id: row.symbol,
        label: row.symbol,
        securityID: row.securityID,
        cents: 0,
      };
      slice.cents += toCents(row.value);
      bySecurity.set(row.securityID, slice);
    }
  }
  const slices = [...bySecurity.values()]
    .map(({ cents, ...slice }) => ({ ...slice, value: cents / 100 }))
    .sort((a, b) => b.value - a.value);
  if (cash > 0) slices.push({ id: "cash", label: "Cash", value: cash / 100 });
  return slices.filter((slice) => slice.value > 0);
}

/**
 * The change in a chart's total between two dates of its history (the
 * brush): the nearest points at or inside the span. The total is the sum of
 * the points' `keys` (the series shown). Null when the span holds fewer than
 * two points or a total isn't known. Deposits and withdrawals in the span
 * (or a holding's buys and sales) count as change.
 */
export function spanChange(history, keys, fromDate, toDate) {
  const [first, last] =
    fromDate <= toDate ? [fromDate, toDate] : [toDate, fromDate];
  const points = history.filter(
    (point) => point.date >= first && point.date <= last,
  );
  if (points.length < 2) return null;
  const total = (point) =>
    sumOrNull(
      keys.map((key) => ({ value: point[key] })),
      "value",
    );
  const start = total(points[0]);
  const end = total(points.at(-1));
  if (start == null || end == null) return null;
  return {
    from: points[0].date,
    to: points.at(-1).date,
    start,
    end,
    change: Math.round((end - start) * 100) / 100,
    percent: start ? (end - start) / start : null, // a fraction
  };
}

/**
 * What the portfolio gained over the value chart's range, without the money
 * put in or taken out: `shown` are the chart's daily points in the range,
 * `keys` its series and `activities` those in view. `added` is the deposits
 * less the withdrawals, and `dividends` a part of the gain. `isWhole` says nothing happened before the range, so
 * the gain counts from nothing. Null when a value or an amount isn't known.
 */
export function rangeGain(shown, keys, activities) {
  if (!shown.length) return null;
  const first = shown[0];
  const last = shown.at(-1);
  const isWhole = !activities.some((row) => row.activityDate < first.date);
  const total = (point) =>
    sumOrNull(
      keys.map((key) => ({ value: point[key] })),
      "value",
    );
  const start = isWhole ? 0 : total(first);
  const end = total(last);
  const inSpan = activities.filter(
    (row) =>
      row.activityDate <= last.date &&
      (isWhole || row.activityDate > first.date),
  );
  const amountOf = (...types) =>
    sumOrNull(
      inSpan.filter((row) => types.includes(row.activityType)),
      "activityAmount",
    );
  const added = amountOf("deposit", "withdrawal");
  const dividends = amountOf("dividend");
  if ([start, end, added, dividends].includes(null)) return null;
  return {
    gain: (toCents(end) - toCents(start) - toCents(added)) / 100,
    added,
    dividends,
    isWhole,
  };
}

/**
 * One security over the accounts in view, for the holding view: `holdings`
 * are its rows (one per account holding it, the snapshot's `holdings`) and
 * `sold` the accounts that sold it all (`soldHoldings`). Null when there are
 * neither. A figure is null when a part of it is; average cost and price are
 * in the security's currency.
 */
export function holdingSummary(holdings, sold) {
  const first = holdings[0] ?? sold[0];
  if (!first) return null;
  const shares = holdings.reduce((total, row) => total + row.shares, 0);
  const value = sumOrNull(holdings, "value");
  const cost = sumOrNull(holdings, "cost");
  const gain =
    value == null || cost == null
      ? null
      : (toCents(value) - toCents(cost)) / 100;
  const all = [...holdings, ...sold];
  const realized = sumOrNull(all, "realized");
  const dividends = sumOrNull(all, "dividends");
  const today = sumOrNull(holdings, "today");
  return {
    securityID: first.securityID,
    symbol: first.symbol,
    name: first.name,
    currency: first.currency,
    isSold: holdings.length === 0,
    shares,
    value,
    cost,
    gain,
    gainPct: gain != null && cost ? gain / cost : null,
    today,
    todayPct:
      today != null && value != null && value !== today
        ? today / (value - today)
        : null,
    // The average over the accounts, weighted by their shares
    avgCost: shares
      ? holdings.reduce((total, row) => total + row.avgCost * row.shares, 0) /
        shares
      : null,
    price: holdings[0]?.price ?? null,
    realized,
    dividends,
    // Unrealized (none once sold), realized and dividends
    totalReturn: sumOrNull(
      [
        { value: holdings.length ? gain : 0 },
        { value: realized },
        { value: dividends },
      ],
      "value",
    ),
    since: holdings.map((row) => row.since).sort()[0] ?? null,
    soldOn: sold.map((row) => row.soldOn).sort().at(-1) ?? null,
  };
}

// The holdings drawn on their own in the value chart by holding; the rest
// are one series, "Other"
export const CHART_HOLDINGS = 6;

/**
 * The value chart by holding: a series per security, largest value today
 * first (then ones no longer held), at most CHART_HOLDINGS of them and
 * "Other" for the rest (unless that is only one more), then cash. `history`
 * is `GET /api/portfolio/holding-history`'s answer and `holdingRows` the
 * holdings in view (`holdingRowsOf`). Returns `{ series: [{ key, label,
 * securityID, rank }], rows }`: `rows` hold each series' value per day (0
 * while a holding isn't held; Other added up, null when a part is), and
 * `rank` is the series' place among the holdings (the allocation donut's
 * colour), null for Other and cash.
 */
export function holdingSeries(history, holdingRows) {
  const valueOf = new Map();
  const symbolOf = new Map();
  for (const row of holdingRows) {
    if (row.isCash) continue;
    valueOf.set(
      row.securityID,
      (valueOf.get(row.securityID) ?? 0) + (row.value ?? 0),
    );
    symbolOf.set(row.securityID, row.symbol);
  }
  const inHistory = new Set();
  for (const point of history)
    for (const key of Object.keys(point))
      if (key.startsWith("value")) inHistory.add(Number(key.slice(5)));
  const held = [...valueOf.keys()].sort(
    (a, b) => valueOf.get(b) - valueOf.get(a),
  );
  const notHeld = [...inHistory]
    .filter((id) => !valueOf.has(id))
    .sort((a, b) => a - b);
  const ordered = [...held, ...notHeld];
  const shown =
    ordered.length > CHART_HOLDINGS + 1
      ? ordered.slice(0, CHART_HOLDINGS)
      : ordered;
  const rest = ordered.slice(shown.length);

  const series = shown.map((securityID, rank) => ({
    key: `value${securityID}`,
    label: symbolOf.get(securityID) ?? null,
    securityID,
    rank,
  }));
  if (rest.length)
    series.push({ key: "other", label: "Other", securityID: null, rank: null });
  series.push({ key: "cash", label: "Cash", securityID: null, rank: null });

  // A holding not held on a day is worth 0 then (null is unknown)
  const valueOn = (point, securityID) =>
    `value${securityID}` in point ? point[`value${securityID}`] : 0;
  const rows = history.map((point) => {
    const row = { date: point.date, cash: point.cash };
    for (const securityID of shown)
      row[`value${securityID}`] = valueOn(point, securityID);
    if (rest.length)
      row.other = sumOrNull(
        rest.map((securityID) => ({ value: valueOn(point, securityID) })),
        "value",
      );
    return row;
  });
  return { series, rows };
}
