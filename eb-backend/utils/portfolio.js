// The portfolio's arithmetic, kept free of the database so it can be unit
// tested: what an investment account holds, its cash, gains and value in CAD
// on a date, worked out from its activities (buy, sell, deposit, withdrawal,
// dividend, split) and the saved prices and USD/CAD rates.
// Portfolio.queries.js reads the rows and uses it for the page's snapshot
// and value history, and PortfolioNetWorth.queries.js for the month-end
// values it writes to Net Worth.
//
// While adding up, money is kept in cents and shares in millionths, so sums
// don't drift; results are in dollars and shares. An activity's CAD amount
// counts from its activity date, even when the broker books it later (it is
// then pending cash). A value is incomplete (null) only when a CAD amount (a
// row saved before every activity had one), a price or a USD rate it needs
// is missing. Saved closes are the real prices of their day: a split
// multiplies the shares from its date and leaves the cost, and a close from
// before a split the ledger has applied is divided by its ratio; `splitHints`
// finds the splits Yahoo listed that an account has no Split for. It also has the rules for a saved trade's CAD amount and for
// the rate or fee a typed amount works out to (`signedAmount`,
// `tradeAmount`, `rateFromAmount`, `feeFromAmount`), which
// Portfolio.queries.js applies.
const ApiError = require("./ApiError");

const MICROS = 1e6;

/** Shares as whole millionths. */
const toMicros = (quantity) => Math.round(quantity * MICROS);

/** Dollars as whole cents. */
const toCents = (amount) => Math.round(amount * 100);

/** Rounds to `places` decimal places. */
const roundTo = (number, places) =>
  Math.round(number * 10 ** places) / 10 ** places;

const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

/** Orders activities by date, then by ID (the order they were entered). */
const byDateThenID = (a, b) =>
  a.activityDate.localeCompare(b.activityDate) || a.activityID - b.activityID;

/** Orders activities by fill time, then by ID. */
const byFillTime = (a, b) =>
  Date.parse(a.activityFillTime) - Date.parse(b.activityFillTime) ||
  a.activityID - b.activityID;

/**
 * A budget transaction in an account's funding envelope as the activity it
 * stands for: money spent from the envelope (-500) is a deposit (+500), money
 * back into it (+300) a withdrawal (-300). It has no activityID (null counts
 * as 0 in the orderings here, so on one day it comes before the trades and a
 * contribution funds a buy made that day) and no trade fields.
 *
 * @param {Object} transaction - transactionID, transactionDate,
 *   transactionAmt (not 0) and transactionMemo.
 * @param {number} accountID - The account the envelope funds.
 * @returns {Object} A row like those of readActivities.
 */
function activityFromTransfer(transaction, accountID) {
  const { transactionID, transactionDate, transactionAmt } = transaction;
  return {
    activityID: null,
    transactionID,
    gridRowID: `budget-${transactionID}`,
    portfolioAccountID: accountID,
    activityDate: transactionDate,
    activityType: transactionAmt < 0 ? "deposit" : "withdrawal",
    activityAmount: -transactionAmt,
    activityMemo: transaction.transactionMemo ?? null,
    securityID: null,
    securitySymbol: null,
    securityName: null,
    securityCurrency: null,
    activityQuantity: null,
    activityPrice: null,
    activityFee: null,
    activityNativeAmount: null,
    activityFillTime: null,
    activityBookingDate: null,
    activityConversionRate: null,
    activityConversionMemo: null,
    activityMarketRate: null,
  };
}

const isSplit = (activity) => activity.activityType === "split";

/**
 * Puts activities in the order they happened: by date, then by ID. A day's
 * splits come first (the shares trade split from the morning of its date);
 * of the rest, the ones with a fill time are put in time order among
 * themselves, while those without one keep their place.
 *
 * @param {Object[]} activities
 * @returns {Object[]} A new array.
 */
function inFillOrder(activities) {
  const ordered = [];
  const days = Map.groupBy(activities.toSorted(byDateThenID), (activity) =>
    activity.activityDate
  );
  for (const day of days.values()) {
    const rest = day.filter((activity) => !isSplit(activity));
    const timed = rest.filter((activity) => activity.activityFillTime);
    timed.sort(byFillTime);
    ordered.push(...day.filter(isSplit));
    for (const activity of rest)
      ordered.push(activity.activityFillTime ? timed.shift() : activity);
  }
  return ordered;
}

/**
 * A ledger with nothing in it: what one account holds while its activities
 * are applied in order with applyActivity.
 */
function emptyLedger() {
  return {
    // securityID -> { currency, shares (millionths), cadCost (cents, null
    // while a buy's CAD amount is missing), nativeCost (in the security's
    // currency), splits ({ date, ratio } applied to it), since (the date
    // of the buy that opened it) }
    positions: new Map(),
    // securityID -> { realized, dividends (cents, all time), soldOn (the
    // last sale's date) }, for every security bought or paid a dividend
    bySecurity: new Map(),
    knownCents: 0, // every known CAD amount, booked or pending
    laterBookings: [], // { bookingDate, cents } booked after their activity date
    missingAmounts: 0, // activities whose CAD amount isn't known yet
    realized: {}, // year -> cents
    dividends: {}, // year -> cents
  };
}

/** Adds cents to a year's total. */
function addToYear(totals, year, cents) {
  totals[year] = (totals[year] ?? 0) + cents;
}

/** Records an activity's CAD amount: known (maybe booked later) or missing. */
function recordCash(ledger, activity, cents) {
  if (cents == null) {
    ledger.missingAmounts += 1;
    return;
  }
  ledger.knownCents += cents;
  const bookingDate = activity.activityBookingDate;
  if (bookingDate && bookingDate > activity.activityDate)
    ledger.laterBookings.push({ bookingDate, cents });
}

/** The ledger's all-time totals for a security, made if it has none. */
function totalsFor(ledger, securityID) {
  let totals = ledger.bySecurity.get(securityID);
  if (!totals) {
    totals = { realized: 0, dividends: 0, soldOn: null };
    ledger.bySecurity.set(securityID, totals);
  }
  return totals;
}

/** The ledger's position in an activity's security, made if it has none. */
function positionFor(ledger, activity) {
  let position = ledger.positions.get(activity.securityID);
  if (!position) {
    position = {
      currency: activity.securityCurrency,
      shares: 0,
      cadCost: 0,
      nativeCost: 0,
      splits: [],
      since: activity.activityDate,
    };
    ledger.positions.set(activity.securityID, position);
    totalsFor(ledger, activity.securityID);
  }
  return position;
}

/**
 * What a buy cost in the security's own currency: the broker's fill amount
 * if given, else shares times price, plus the fee.
 */
function nativeFillCost(activity) {
  const fill =
    activity.activityNativeAmount ??
    activity.activityQuantity * activity.activityPrice;
  return fill + (activity.activityFee ?? 0);
}

/** Adds a buy's shares and its cost, in CAD (the booked debit) and natively. */
function applyBuy(ledger, activity, cents) {
  const position = positionFor(ledger, activity);
  position.shares += toMicros(activity.activityQuantity);
  position.nativeCost += nativeFillCost(activity);
  if (cents == null || position.cadCost == null) position.cadCost = null;
  else position.cadCost -= cents;
}

/**
 * Removes a sale's shares at average cost and books its realized gain: the
 * CAD proceeds less the CAD cost of the shares sold. A position sold out
 * starts afresh.
 *
 * @throws {ApiError} 400 when the sale is for more shares than are held.
 */
function applySell(ledger, activity, cents) {
  const position = positionFor(ledger, activity);
  const sold = toMicros(activity.activityQuantity);
  if (sold > position.shares)
    throw new ApiError(400, "A sale would exceed shares held on its trade date.");

  const portion = sold / position.shares;
  const cadCostSold =
    position.cadCost == null ? null : position.cadCost * portion;
  const totals = totalsFor(ledger, activity.securityID);
  totals.soldOn = activity.activityDate;
  if (cents != null && cadCostSold != null) {
    addToYear(
      ledger.realized,
      activity.activityDate.slice(0, 4),
      cents - cadCostSold
    );
    totals.realized += cents - cadCostSold;
  }

  position.shares -= sold;
  position.nativeCost -= position.nativeCost * portion;
  if (cadCostSold != null) position.cadCost -= cadCostSold;
  if (position.shares === 0) ledger.positions.delete(activity.securityID);
}

/**
 * Multiplies a position's shares by a split's ratio (new for old), to the
 * millionth. The CAD and native costs stay, so the average cost changes and
 * no gain is booked; a split has no cash.
 *
 * @throws {ApiError} 400 when the account holds none of the security then.
 */
function applySplit(ledger, activity) {
  const position = ledger.positions.get(activity.securityID);
  if (!position) {
    const security = activity.securitySymbol ?? "this security";
    throw new ApiError(
      400,
      `There are no shares of ${security} to split on ${activity.activityDate}.`
    );
  }
  const ratio = activity.activitySplitNew / activity.activitySplitOld;
  position.shares = Math.round(position.shares * ratio);
  position.splits.push({ date: activity.activityDate, ratio });
  if (position.shares === 0) ledger.positions.delete(activity.securityID);
}

/**
 * Applies one activity to a ledger. Activities must come in the order of
 * inFillOrder.
 *
 * @throws {ApiError} 400 when a sale is for more shares than are held, or a
 *   split is of a security that isn't held.
 */
function applyActivity(ledger, activity) {
  if (isSplit(activity)) {
    applySplit(ledger, activity);
    return;
  }
  const cents =
    activity.activityAmount == null ? null : toCents(activity.activityAmount);
  recordCash(ledger, activity, cents);

  if (activity.activityType === "dividend" && cents != null) {
    addToYear(ledger.dividends, activity.activityDate.slice(0, 4), cents);
    if (activity.securityID)
      totalsFor(ledger, activity.securityID).dividends += cents;
  }
  if (activity.activityType === "buy") applyBuy(ledger, activity, cents);
  if (activity.activityType === "sell") applySell(ledger, activity, cents);
}

/**
 * A close in the position's current shares: divided by the ratio of every
 * split dated after the close's day (the morning of a split, before its
 * first close is saved). Null without a close.
 *
 * @param {{close: number, date: string}|undefined} quote
 */
function priceAfterSplits(position, quote) {
  if (!quote) return null;
  const ratio = position.splits
    .filter((split) => split.date > quote.date)
    .reduce((product, split) => product * split.ratio, 1);
  return ratio === 1 ? quote.close : roundTo(quote.close / ratio, 4);
}

/**
 * A position's shares, costs and CAD market value (null without a price, or
 * a USD rate for a USD security). `avgCost` is per share in the security's
 * own currency; `cost` is the CAD cost basis, which gains are measured from.
 */
function holdingOf(securityID, position, prices, usdToCad) {
  const shares = position.shares / MICROS;
  const price = priceAfterSplits(position, prices.get(securityID));
  const rate = position.currency === "USD" ? usdToCad : 1;
  const value =
    price == null || rate == null ? null : toCents(shares * price * rate) / 100;
  return {
    securityID,
    shares,
    currency: position.currency,
    price,
    cost: position.cadCost == null ? null : Math.round(position.cadCost) / 100,
    avgCost: roundTo(position.nativeCost / shares, 4),
    value,
    since: position.since,
  };
}

/** Year totals in cents as dollars. */
const yearsInDollars = (totals) =>
  Object.fromEntries(
    Object.entries(totals).map(([year, cents]) => [year, Math.round(cents) / 100])
  );

/**
 * What a ledger is worth on `date`: holdings at the given prices and rate,
 * cash booked by then, and pending cash (known amounts booked later). The
 * value counts both kinds of cash, and is null when an amount, price or
 * rate is missing.
 *
 * @param {Object} ledger - From emptyLedger, with the activities up to
 *   `date` applied.
 * @param {string} date - yyyy-MM-dd.
 * @param {Map<number, {close: number, date: string}>} prices - The newest
 *   close per securityID, in its currency, with its date.
 * @param {number|null} usdToCad
 */
function valuation(ledger, date, prices, usdToCad) {
  const pendingCents = sum(
    ledger.laterBookings
      .filter((booking) => booking.bookingDate > date)
      .map((booking) => booking.cents)
  );
  const holdings = [...ledger.positions].map(([securityID, position]) =>
    holdingOf(securityID, position, prices, usdToCad)
  );
  const complete =
    ledger.missingAmounts === 0 &&
    holdings.every((holding) => holding.value != null);
  const holdingCents = sum(holdings.map((holding) => toCents(holding.value)));

  return {
    cash: (ledger.knownCents - pendingCents) / 100,
    pendingCash: pendingCents / 100,
    holdings,
    value: complete ? (ledger.knownCents + holdingCents) / 100 : null,
    realized: yearsInDollars(ledger.realized),
    dividends: yearsInDollars(ledger.dividends),
    securities: [...ledger.bySecurity].map(([securityID, totals]) => ({
      securityID,
      realized: Math.round(totals.realized) / 100,
      dividends: Math.round(totals.dividends) / 100,
      soldOn: totals.soldOn,
    })),
  };
}

/**
 * One account on a date: its activities up to `cutoff` applied in order and
 * valued with the given prices and rate.
 *
 * @param {Object[]} activities - The account's activities, any order.
 * @param {string} cutoff - yyyy-MM-dd.
 * @param {Map<number, {close: number, date: string}>} [prices] - The newest
 *   close per securityID on the cutoff, with its date.
 * @param {number|null} [usdToCad] - The USD/CAD rate on the cutoff.
 * @returns {{cash: number, pendingCash: number, holdings: Object[],
 *   value: number|null, realized: Object, dividends: Object,
 *   securities: Object[]}}
 *   `realized` and `dividends` are dollars per year; `securities` are each
 *   security's all-time `{ securityID, realized, dividends, soldOn }`, held
 *   now or not.
 * @throws {ApiError} 400 when a sale is for more shares than are held, or a
 *   split is of a security that isn't held.
 */
function portfolioAt(activities, cutoff, prices = new Map(), usdToCad = null) {
  const ledger = emptyLedger();
  for (const activity of inFillOrder(activities)) {
    if (activity.activityDate > cutoff) break;
    applyActivity(ledger, activity);
  }
  return valuation(ledger, cutoff, prices, usdToCad);
}

/** A saved price row as its close and the close's date. */
const quoteOf = (row) => ({ close: row.priceClose, date: row.priceDate });

/**
 * The newest saved price per security, and the newest USD rate, on or
 * before `date`.
 *
 * @param {{prices: Object[], rates: Object[]}} market - See valueHistory.
 * @param {string} date - yyyy-MM-dd.
 * @returns {{prices: Map<number, {close: number, date: string}>,
 *   usdToCad: number|null}}
 */
function marketOn(market, date) {
  const prices = new Map();
  for (const row of market.prices)
    if (row.priceDate <= date) prices.set(row.securityID, quoteOf(row));
  const rate = market.rates.findLast((row) => row.rateDate <= date);
  return { prices, usdToCad: rate?.rateToCad ?? null };
}

/**
 * Walks every account's ledger through `dates` in one pass: activities,
 * prices and rates are applied as their dates come up, instead of replaying
 * the whole ledger for every date. `pointOn(date, ledgers, prices,
 * usdToCad)` makes each date's point.
 *
 * @param {Object[]} activities - Every account's activities, any order.
 * @param {number[]} accountIDs - The accounts to walk; others' activities
 *   are skipped.
 * @param {string[]} dates - yyyy-MM-dd, ascending.
 * @param {{prices: Object[], rates: Object[]}} market - Saved prices
 *   ({ securityID, priceDate, priceClose }) and USD rates ({ rateDate,
 *   rateToCad }), each sorted by date.
 */
function walkHistory(activities, accountIDs, dates, market, pointOn) {
  const ordered = inFillOrder(activities);
  const ledgers = new Map(accountIDs.map((id) => [id, emptyLedger()]));
  const prices = new Map();
  let usdToCad = null;
  let nextActivity = 0;
  let nextPrice = 0;
  let nextRate = 0;

  return dates.map((date) => {
    for (; ordered[nextActivity]?.activityDate <= date; nextActivity++) {
      const activity = ordered[nextActivity];
      const ledger = ledgers.get(activity.portfolioAccountID);
      if (ledger) applyActivity(ledger, activity);
    }
    for (; market.prices[nextPrice]?.priceDate <= date; nextPrice++) {
      const row = market.prices[nextPrice];
      prices.set(row.securityID, quoteOf(row));
    }
    for (; market.rates[nextRate]?.rateDate <= date; nextRate++)
      usdToCad = market.rates[nextRate].rateToCad;
    return pointOn(date, ledgers, prices, usdToCad);
  });
}

/**
 * The value of each account on each of `dates` (see walkHistory for the
 * arguments); an account without activities by a date is worth 0 then.
 * Gives the values portfolioAt gives.
 *
 * @returns {Array<{date: string, values: Map<number, number|null>}>}
 */
function valueHistory(activities, accountIDs, dates, market) {
  return walkHistory(
    activities,
    accountIDs,
    dates,
    market,
    (date, ledgers, prices, usdToCad) => {
      const values = new Map();
      for (const [id, ledger] of ledgers)
        values.set(id, valuation(ledger, date, prices, usdToCad).value);
      return { date, values };
    }
  );
}

/** Two amounts in dollars added up, or null when either is. */
const addOrNull = (a, b) =>
  a == null || b == null ? null : (toCents(a) + toCents(b)) / 100;

/**
 * Each security's value, CAD cost and shares on each of `dates`, added up
 * over the given accounts, and their cash (booked or pending, so the
 * holdings and the cash add up to the accounts' value). See walkHistory for
 * the arguments. A security not held on a date is absent from it; a value
 * is null without a price or USD rate, a cost without a buy's CAD amount,
 * and the cash while an activity has no CAD amount.
 *
 * @returns {Array<{date: string, cash: number|null,
 *   holdings: Map<number, {value: number|null, cost: number|null,
 *   shares: number}>}>}
 */
function holdingHistory(activities, accountIDs, dates, market) {
  return walkHistory(
    activities,
    accountIDs,
    dates,
    market,
    (date, ledgers, prices, usdToCad) => {
      const holdings = new Map();
      let cashCents = 0;
      let cashKnown = true;
      for (const ledger of ledgers.values()) {
        cashCents += ledger.knownCents;
        if (ledger.missingAmounts) cashKnown = false;
        for (const [securityID, position] of ledger.positions) {
          const { value, cost, shares } = holdingOf(
            securityID,
            position,
            prices,
            usdToCad
          );
          const total = holdings.get(securityID);
          holdings.set(
            securityID,
            total
              ? {
                  value: addOrNull(total.value, value),
                  cost: addOrNull(total.cost, cost),
                  shares: roundTo(total.shares + shares, 6),
                }
              : { value, cost, shares }
          );
        }
      }
      return { date, cash: cashKnown ? cashCents / 100 : null, holdings };
    }
  );
}

// A Split activity this many days either side of Yahoo's date counts as it
const SPLIT_MATCH_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether a Split activity is the split Yahoo listed: same ratio, near its date. */
const matchesSplit = (activity, split) =>
  isSplit(activity) &&
  activity.securityID === split.securityID &&
  activity.activitySplitNew * split.splitOld ===
    activity.activitySplitOld * split.splitNew &&
  Math.abs(Date.parse(activity.activityDate) - Date.parse(split.splitDate)) <=
    SPLIT_MATCH_DAYS * DAY_MS;

/**
 * The splits Yahoo listed that an account held shares for the day before,
 * and that the account has no Split activity for (same ratio, within a week
 * of Yahoo's date): what the Portfolio page and the assistant point out.
 * The app never adds them itself.
 *
 * @param {Object[]} splits - Saved splits: { securityID, securitySymbol,
 *   splitDate, splitNew, splitOld }.
 * @param {Map<number, Object[]>} activitiesByAccount - Each account's
 *   activities.
 * @returns {Object[]} { portfolioAccountID, securityID, symbol, splitDate,
 *   splitNew, splitOld }
 */
function splitHints(splits, activitiesByAccount) {
  const hints = [];
  for (const split of splits)
    for (const [accountID, activities] of activitiesByAccount) {
      if (activities.some((activity) => matchesSplit(activity, split))) continue;
      const before = activities.filter(
        (activity) => activity.activityDate < split.splitDate
      );
      const held = portfolioAt(before, split.splitDate).holdings.some(
        (holding) => holding.securityID === split.securityID
      );
      if (held)
        hints.push({
          portfolioAccountID: accountID,
          securityID: split.securityID,
          symbol: split.securitySymbol,
          splitDate: split.splitDate,
          splitNew: split.splitNew,
          splitOld: split.splitOld,
        });
    }
  return hints;
}

/**
 * Dollars rounded to cents. Rounding the cents' 12 significant digits first
 * drops floating-point noise (15 x 32.37 is 485.54999999999995), so only a
 * real half cent rounds up.
 */
const roundCents = (dollars) =>
  Math.round(Number((dollars * 100).toPrecision(12))) / 100;

/**
 * An amount with the sign its activity type gives it: buys and withdrawals
 * are debits (negative), sales, deposits and dividends credits. People type
 * the number without a sign.
 *
 * @param {string} type - The activity type.
 * @param {number} amount
 */
const signedAmount = (type, amount) =>
  type === "buy" || type === "withdrawal" ? -Math.abs(amount) : Math.abs(amount);

/** A trade's fill in its security's currency: the broker's fill amount, else shares x price. */
const tradeFill = (activity) =>
  activity.activityNativeAmount ??
  activity.activityQuantity * activity.activityPrice;

/**
 * What a trade's rate multiplies, in its security's currency: the fill plus
 * the fee for a buy, less the fee for a sale.
 */
function tradeBase(activity) {
  const fee = activity.activityFee ?? 0;
  const fill = tradeFill(activity);
  return activity.activityType === "buy" ? fill + fee : fill - fee;
}

/**
 * A trade's CAD amount, worked out from its fill: (shares x price + fee) x
 * rate for a buy, as a debit; (shares x price - fee) x rate for a sale, a
 * credit. The broker's fill amount, when given, replaces shares x price.
 * Rounded to cents.
 *
 * @param {Object} activity - A buy or sell.
 * @param {number} rate - CAD per unit of the security's currency (1 for CAD).
 */
function tradeAmount(activity, rate) {
  const amount = roundCents(tradeBase(activity) * rate);
  return activity.activityType === "buy" ? -amount : amount;
}

/**
 * The rate (CAD per USD) at which a USD trade comes to `amount` CAD:
 * |amount| / (fill + fee) for a buy, / (fill - fee) for a sale, to 6 places.
 * Null when a sale's fee leaves nothing to convert.
 *
 * @param {Object} activity - A buy or sell of a USD security.
 * @param {number} amount - The CAD amount, either sign.
 */
function rateFromAmount(activity, amount) {
  const base = tradeBase(activity);
  return base > 0 ? roundTo(Math.abs(amount) / base, 6) : null;
}

/**
 * The fee at which a CAD trade comes to `amount`: |amount| - fill for a buy,
 * fill - |amount| for a sale, rounded to cents. Negative when the amount
 * doesn't fit the fill (less than it for a buy, more than it for a sale).
 *
 * @param {Object} activity - A buy or sell of a CAD security.
 * @param {number} amount - The CAD amount, either sign.
 */
function feeFromAmount(activity, amount) {
  const fill = tradeFill(activity);
  return roundCents(
    activity.activityType === "buy"
      ? Math.abs(amount) - fill
      : fill - Math.abs(amount)
  );
}

module.exports = {
  byDateThenID,
  activityFromTransfer,
  portfolioAt,
  marketOn,
  valueHistory,
  holdingHistory,
  splitHints,
  signedAmount,
  tradeAmount,
  rateFromAmount,
  feeFromAmount,
};
