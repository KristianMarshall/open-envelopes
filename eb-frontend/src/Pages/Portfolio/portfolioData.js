// Pure helpers that turn the API's snapshot (`GET /api/portfolio`) into what
// the Portfolio page shows. A value the API couldn't work out (a missing
// price, a CAD amount not booked yet) is null, and a total over it is null
// too: the page shows a dash and says the figures are incomplete, never $0.
// It also words the note about a split Yahoo lists that has no Split
// activity (the snapshot's `splitHints`) and fills in the Split it offers.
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

/** Whether two URLs of the page differ in nothing but the `tab` parameter */
export function onlyTabChanged(currentUrl, nextUrl) {
  const withoutTab = (url) => {
    const params = new URLSearchParams(url.search);
    params.delete("tab");
    return `${url.pathname}?${params}`;
  };
  return (
    currentUrl.search !== nextUrl.search &&
    withoutTab(currentUrl) === withoutTab(nextUrl)
  );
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
 * accounts together, largest first) and one for cash. Null when a holding has
 * no value yet, since the slices wouldn't add up to the total.
 */
export function allocationSlices(rows) {
  if (rows.some((row) => row.value == null)) return null;
  const bySymbol = new Map();
  let cash = 0;
  for (const row of rows) {
    if (row.isCash) cash += toCents(row.value);
    else
      bySymbol.set(
        row.symbol,
        (bySymbol.get(row.symbol) ?? 0) + toCents(row.value),
      );
  }
  const slices = [...bySymbol]
    .map(([symbol, cents]) => ({
      id: symbol,
      label: symbol,
      value: cents / 100,
    }))
    .sort((a, b) => b.value - a.value);
  if (cash > 0) slices.push({ id: "cash", label: "Cash", value: cash / 100 });
  return slices.filter((slice) => slice.value > 0);
}

/**
 * The change in the accounts' total value between two dates of the value
 * chart's history (the brush): the nearest points at or inside the span.
 * Null when the span holds fewer than two points or a total isn't known.
 * Deposits and withdrawals in the span count as change.
 */
export function spanChange(history, accounts, fromDate, toDate) {
  const [first, last] =
    fromDate <= toDate ? [fromDate, toDate] : [toDate, fromDate];
  const points = history.filter(
    (point) => point.date >= first && point.date <= last,
  );
  if (points.length < 2) return null;
  const total = (point) =>
    sumOrNull(
      accounts.map((account) => ({
        value: point[`account${account.portfolioAccountID}`],
      })),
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
