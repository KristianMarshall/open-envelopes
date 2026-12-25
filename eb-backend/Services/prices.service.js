// The price source: Yahoo Finance through yahoo-finance2, the only module
// that imports it. `search` finds securities for the symbol picker,
// `priceHistory` fetches one security's prices for its price chart (within
// the day for a short range; nothing is saved), and
// `history` fetches daily closes (and USD/CAD rates, symbol USDCAD=X) and
// the splits Yahoo lists, for PortfolioPrices.queries.js to save. Yahoo's
// closes are adjusted for later splits; `history` turns them back into each
// day's real price. Only symbols leave the server. With PRICE_SOURCE=mock
// (the e2e backend) all three answer from fixed data, so tests make no outside
// calls.
const { DateTime } = require("luxon");
const ApiError = require("../utils/ApiError");

const TIMEOUT_MS = 5000;
const SYMBOL_PATTERN = /^[A-Z0-9.^=-]{1,20}$/;
const QUOTE_TYPES = ["EQUITY", "ETF", "MUTUALFUND"];
const CURRENCIES = ["CAD", "USD"];
const USD_CAD = "USDCAD=X";
// What the mock answers for every weekday
const MOCK_PRICE = 160;
const MOCK_USD_CAD = 1.4;
// The mock's one split, of a made-up symbol (the mock's search calls every
// .TO symbol CAD)
const MOCK_SPLIT = {
  symbol: "SPLT.TO",
  date: "2022-12-01",
  splitNew: 2,
  splitOld: 1,
};

const isMock = () => process.env.PRICE_SOURCE === "mock";
const isSupported = (symbol) => SYMBOL_PATTERN.test(symbol);
// What a search takes: a symbol or part of a name, spaces included ("S&P 500")
const SEARCH_PATTERN = /^[A-Z0-9 .^=&'-]{1,50}$/;

/** `fetch` that gives up after TIMEOUT_MS, as well as on the caller's signal. */
function fetchWithTimeout(input, options) {
  const signals = [AbortSignal.timeout(TIMEOUT_MS)];
  if (options?.signal) signals.push(options.signal);
  return fetch(input, { ...options, signal: AbortSignal.any(signals) });
}

let client;
/** The Yahoo client, loaded on first use. */
function yahoo() {
  if (!client) {
    const { default: YahooFinance } = require("yahoo-finance2");
    client = new YahooFinance({ fetch: fetchWithTimeout });
  }
  return client;
}

/** The mock's search: one made-up match for a symbol, none for a name. */
const mockSearch = (query) =>
  isSupported(query)
    ? [
        {
          securitySymbol: query,
          securityName: `Test ${query}`,
          securityCurrency: query.endsWith(".TO") ? "CAD" : "USD",
          securityType: "EQUITY",
        },
      ]
    : [];

/**
 * Securities matching a symbol or part of a name: stocks, ETFs and mutual funds quoted in CAD
 * or USD, as `{ securitySymbol, securityName, securityCurrency,
 * securityType }`.
 *
 * @throws {ApiError} 400 when the text isn't a symbol or a name.
 */
async function search(text) {
  const query =
    typeof text === "string"
      ? text.trim().replace(/\s+/g, " ").toUpperCase()
      : "";
  if (!SEARCH_PATTERN.test(query))
    throw new ApiError(400, "Enter a ticker symbol or a name to search.");
  if (isMock()) return mockSearch(query);

  const result = await yahoo().search(query, { quotesCount: 8, newsCount: 0 });
  const candidates = result.quotes.filter(
    (row) =>
      row.isYahooFinance &&
      isSupported(row.symbol) &&
      QUOTE_TYPES.includes(row.quoteType),
  );
  if (!candidates.length) return [];

  const quotes = await yahoo().quote(candidates.map((row) => row.symbol));
  return quotes
    .filter((row) => CURRENCIES.includes(row.currency))
    .map((row) => ({
      securitySymbol: row.symbol,
      securityName: row.longName ?? row.shortName ?? row.symbol,
      securityCurrency: row.currency,
      securityType: row.quoteType,
    }));
}

/**
 * Real closes from Yahoo's, which are adjusted for every split after their
 * day: each close times the ratio (new for old) of the splits dated after
 * it, to 4 places. A split's own day is already in split shares.
 *
 * @param {Array<[string, number]>} quotes - `[[date, close], ...]` as Yahoo
 *   gives them.
 * @param {Array<{date: string, splitNew: number, splitOld: number}>} splits
 *   - The splits in the same response.
 * @returns {Array<[string, number]>}
 */
function realCloses(quotes, splits) {
  return quotes.map(([day, close]) => {
    const ratio = splits
      .filter((split) => split.date > day)
      .reduce(
        (product, split) => product * (split.splitNew / split.splitOld),
        1,
      );
    return [day, ratio === 1 ? close : Math.round(close * ratio * 1e4) / 1e4];
  });
}

/**
 * The mock's closes, adjusted as Yahoo's are: the same price (or rate) every
 * weekday. SPLT.TO splits 2 for 1 on MOCK_SPLIT.date, so its adjusted closes
 * are all half the price, which realCloses turns back into the price before
 * the split and half of it after.
 */
function mockHistory(symbol, start, end) {
  const isSplit = symbol === MOCK_SPLIT.symbol;
  let close = symbol === USD_CAD ? MOCK_USD_CAD : MOCK_PRICE;
  if (isSplit) close /= MOCK_SPLIT.splitNew / MOCK_SPLIT.splitOld;
  const quotes = [];
  let day = DateTime.fromISO(start);
  for (; day.toISODate() <= end; day = day.plus({ days: 1 }))
    if (day.weekday <= 5) quotes.push([day.toISODate(), close]);
  const inRange = MOCK_SPLIT.date >= start && MOCK_SPLIT.date <= end;
  const { date, splitNew, splitOld } = MOCK_SPLIT;
  return {
    quotes,
    splits: isSplit && inRange ? [{ date, splitNew, splitOld }] : [],
  };
}

/** Yahoo's daily closes and splits from `start` to `end`, as Yahoo adjusts them. */
async function yahooHistory(symbol, start, end, currency) {
  const dayAfterEnd = DateTime.fromISO(end).plus({ days: 1 }).toISODate();
  const chart = await yahoo().chart(symbol, {
    period1: start,
    period2: dayAfterEnd,
    interval: "1d",
  });
  if (currency && chart.meta.currency !== currency)
    throw new Error("Yahoo price currency differs from the saved security.");

  const zone = chart.meta.exchangeTimezoneName;
  const dayOf = (date) => DateTime.fromJSDate(date, { zone }).toISODate();
  const quotes = chart.quotes.flatMap(({ date, close }) => {
    const day = dayOf(date);
    const inRange = day && day >= start && day <= end;
    return inRange && close > 0 ? [[day, close]] : [];
  });
  const splits = (chart.events?.splits ?? [])
    .filter((split) => split.numerator > 0 && split.denominator > 0)
    .map((split) => ({
      date: dayOf(split.date),
      splitNew: split.numerator,
      splitOld: split.denominator,
    }));
  return { quotes, splits };
}

/**
 * Daily closes from `start` to `end` (yyyy-MM-dd), each dated in the
 * exchange's time zone and in the real price of its day (Yahoo's are
 * adjusted for later splits: see realCloses), and the splits Yahoo lists in
 * that span: `{ closes: [[date, close], ...], splits: [{ date, splitNew,
 * splitOld }] }`. A split's numbers may not be whole (a stock dividend).
 *
 * @param {string} symbol - A security's symbol, or USDCAD=X for the rate.
 * @param {string} [currency] - The saved security's currency; a price in
 *   another one is refused.
 */
async function history(symbol, start, end, currency) {
  if (!isSupported(symbol)) throw new ApiError(400, "Invalid price symbol.");
  const { quotes, splits } = isMock()
    ? mockHistory(symbol, start, end)
    : await yahooHistory(symbol, start, end, currency);
  return { closes: realCloses(quotes, splits), splits };
}

// --- One security's price chart ---------------------------------------------

// Where the securities trade (CAD and USD ones: Toronto and New York keep the
// same time), so its date says which day's prices are the newest
const MARKET_ZONE = "America/Toronto";
// The price chart's time ranges, as in the page's chartOptions.js. One with
// an `interval` has a price every so many minutes, the others a close a day.
const PRICE_RANGES = {
  "1D": { interval: 5 },
  "1W": { interval: 30, span: { days: 7 } },
  "1M": { span: { months: 1 } },
  "3M": { span: { months: 3 } },
  "6M": { span: { months: 6 } },
  YTD: {},
  "1Y": { span: { years: 1 } },
  "5Y": { span: { years: 5 } },
};
// A range's change counts from the last close on or before its start, which
// weekends and holidays can put a few days earlier
const DAYS_BEFORE_START = 10;
// The same chart asked for again within this time isn't fetched again
const PRICE_HISTORY_MS = 60 * 1000;

const isPriceRange = (range) => Object.hasOwn(PRICE_RANGES, range);

/** Yahoo's prices every `interval` minutes from `start` on: `{ at, date, close }`. */
async function yahooIntraday(symbol, start, interval) {
  const chart = await yahoo().chart(symbol, {
    period1: start,
    interval: `${interval}m`,
    includePrePost: false,
  });
  const zone = chart.meta.exchangeTimezoneName;
  return chart.quotes
    .filter(({ close }) => close > 0)
    .map(({ date, close }) => ({
      at: date.toISOString(),
      date: DateTime.fromJSDate(date, { zone }).toISODate(),
      close,
    }));
}

/** The mock's: each weekday from 9:30 to 4, a dollar up and down around the price. */
function mockIntraday(symbol, start, interval, end) {
  const { quotes } = mockHistory(symbol, start, end);
  return quotes.flatMap(([date, close]) => {
    const open = DateTime.fromISO(`${date}T09:30`, { zone: MARKET_ZONE });
    return Array.from({ length: 390 / interval }, (_, bar) => ({
      at: open.plus({ minutes: bar * interval }).toJSDate().toISOString(),
      date,
      close: Math.round((close + Math.sin(bar / 4)) * 100) / 100,
    }));
  });
}

/** `priceHistory` without its cache. */
async function fetchPriceHistory(symbol, range, currency) {
  const { interval, span } = PRICE_RANGES[range];
  const now = DateTime.now().setZone(MARKET_ZONE);
  const today = now.toISODate();
  // YTD counts from the last close of the year before; 1D is worked out
  // below, from the newest day with a price
  const start = span ? now.minus(span) : now.startOf("year").minus({ days: 1 });
  const fetchFrom = (range === "1D" ? now : start)
    .minus({ days: DAYS_BEFORE_START })
    .toISODate();

  const [{ quotes }, bars] = await Promise.all([
    isMock()
      ? mockHistory(symbol, fetchFrom, today)
      : yahooHistory(symbol, fetchFrom, today, currency),
    !interval
      ? []
      : isMock()
        ? mockIntraday(symbol, fetchFrom, interval, today)
        : yahooIntraday(symbol, fetchFrom, interval),
  ]);
  if (!quotes.length) return { base: null, points: [] };

  const days = quotes.map(([date, close]) => ({ date, close }));
  const newest = days.at(-1);
  const baseIndex =
    range === "1D"
      ? days.length - 2
      : days.findLastIndex((day) => day.date <= start.toISODate());
  // A security listed since the start has none: its first close, then
  const base = days[Math.max(baseIndex, 0)];
  if (!interval) return { base, points: days.slice(Math.max(baseIndex, 0)) };

  const points = bars.filter(
    (bar) => bar.date > base.date && bar.date <= newest.date
  );
  // The day's own close (so far) can differ a little from its last bar
  if (points.at(-1)?.date === newest.date) points.at(-1).close = newest.close;
  return { base, points };
}

const priceHistories = new Map();

/**
 * A security's prices over a time range, for its price chart, in its own
 * currency and as Yahoo adjusts them for splits (so a split isn't a drop).
 *
 * @param {string} range - One of PRICE_RANGES (see isPriceRange).
 * @returns {Promise<{base: {date, close}|null, points: Array<{at?: string,
 *   date: string, close: number}>}>} `base` is the close the range's change
 *   counts from; `at` is the time of a price within the day.
 */
async function priceHistory(symbol, range, currency) {
  if (!isSupported(symbol)) throw new ApiError(400, "Invalid price symbol.");
  const key = `${symbol}:${range}`;
  const saved = priceHistories.get(key);
  if (saved && Date.now() - saved.fetchedAt < PRICE_HISTORY_MS)
    return saved.answer;
  const answer = fetchPriceHistory(symbol, range, currency);
  priceHistories.set(key, { answer, fetchedAt: Date.now() });
  // A failure isn't kept, so the next try asks Yahoo again
  answer.catch(() => priceHistories.delete(key));
  return answer;
}

module.exports = {
  USD_CAD,
  history,
  isPriceRange,
  priceHistory,
  realCloses,
  search,
};
