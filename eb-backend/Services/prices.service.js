// The price source: Yahoo Finance through yahoo-finance2, the only module
// that imports it. `search` finds securities for the symbol picker and
// `history` fetches daily closes (and USD/CAD rates, symbol USDCAD=X) for
// PortfolioPrices.queries.js to save. Only symbols leave the server. With
// PRICE_SOURCE=mock (the e2e backend) both answer from fixed data, so tests
// make no outside calls.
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

const isMock = () => process.env.PRICE_SOURCE === "mock";
const isSupported = (symbol) => SYMBOL_PATTERN.test(symbol);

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

/** The mock's one match for a search. */
const mockSearch = (query) => [
  {
    securitySymbol: query,
    securityName: `Test ${query}`,
    securityCurrency: query.endsWith(".TO") ? "CAD" : "USD",
    securityType: "EQUITY",
  },
];

/**
 * Securities matching a symbol: stocks, ETFs and mutual funds quoted in CAD
 * or USD, as `{ securitySymbol, securityName, securityCurrency,
 * securityType }`.
 *
 * @throws {ApiError} 400 when the text isn't a symbol.
 */
async function search(text) {
  const query = typeof text === "string" ? text.trim().toUpperCase() : "";
  if (!isSupported(query))
    throw new ApiError(400, "Enter a ticker symbol to search.");
  if (isMock()) return mockSearch(query);

  const result = await yahoo().search(query, { quotesCount: 8, newsCount: 0 });
  const candidates = result.quotes.filter(
    (row) =>
      row.isYahooFinance &&
      isSupported(row.symbol) &&
      QUOTE_TYPES.includes(row.quoteType)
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

/** The mock's closes: the same price (or rate) every weekday. */
function mockHistory(symbol, start, end) {
  const close = symbol === USD_CAD ? MOCK_USD_CAD : MOCK_PRICE;
  const closes = [];
  let day = DateTime.fromISO(start);
  for (; day.toISODate() <= end; day = day.plus({ days: 1 }))
    if (day.weekday <= 5) closes.push([day.toISODate(), close]);
  return closes;
}

/**
 * Daily closes from `start` to `end` (yyyy-MM-dd), each dated in the
 * exchange's time zone: `[[date, close], ...]`.
 *
 * @param {string} symbol - A security's symbol, or USDCAD=X for the rate.
 * @param {string} [currency] - The saved security's currency; a price in
 *   another one is refused.
 */
async function history(symbol, start, end, currency) {
  if (!isSupported(symbol)) throw new ApiError(400, "Invalid price symbol.");
  if (isMock()) return mockHistory(symbol, start, end);

  const dayAfterEnd = DateTime.fromISO(end).plus({ days: 1 }).toISODate();
  const chart = await yahoo().chart(symbol, {
    period1: start,
    period2: dayAfterEnd,
    interval: "1d",
  });
  if (currency && chart.meta.currency !== currency)
    throw new Error("Yahoo price currency differs from the saved security.");

  const zone = chart.meta.exchangeTimezoneName;
  return chart.quotes.flatMap(({ date, close }) => {
    const day = DateTime.fromJSDate(date, { zone }).toISODate();
    const inRange = day && day >= start && day <= end;
    return inRange && close > 0 ? [[day, close]] : [];
  });
}

module.exports = { USD_CAD, history, search };
