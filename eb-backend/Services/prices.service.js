// Keeps Yahoo's API and test fixtures out of the Portfolio queries.
const { DateTime } = require("luxon");
const ApiError = require("../utils/ApiError");

const mock = () => process.env.PRICE_SOURCE === "mock";
let client;
function yahoo() {
  if (!client) {
    const { default: YahooFinance } = require("yahoo-finance2");
    client = new YahooFinance({ fetch: (input, options) => fetch(input, {
      ...options,
      signal: AbortSignal.any([...(options?.signal ? [options.signal] : []), AbortSignal.timeout(5000)]),
    }) });
  }
  return client;
}

const supported = (symbol) => /^[A-Z0-9.^=-]{1,20}$/.test(symbol);
const types = ["EQUITY", "ETF", "MUTUALFUND"];
async function search(value) {
  const query = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!supported(query)) throw new ApiError(400, "Enter a ticker symbol to search.");
  if (mock()) return [{ securitySymbol: query, securityName: `Test ${query}`, securityCurrency: query.endsWith(".TO") ? "CAD" : "USD", securityType: "EQUITY" }];
  const result = await yahoo().search(query, { quotesCount: 8, newsCount: 0 });
  const candidates = result.quotes.filter((row) => row.isYahooFinance && supported(row.symbol) && types.includes(row.quoteType));
  if (!candidates.length) return [];
  const quoted = await yahoo().quote(candidates.map((row) => row.symbol));
  return quoted.filter((row) => ["CAD", "USD"].includes(row.currency)).map((row) => ({
    securitySymbol: row.symbol, securityName: row.longName ?? row.shortName ?? row.symbol,
    securityCurrency: row.currency, securityType: row.quoteType,
  }));
}

async function history(symbol, start, end, currency) {
  if (!supported(symbol)) throw new ApiError(400, "Invalid price symbol.");
  if (mock()) {
    const values = [];
    for (let day = DateTime.fromISO(start); day.toISODate() <= end; day = day.plus({ days: 1 }))
      if (day.weekday <= 5) values.push([day.toISODate(), symbol === "USDCAD=X" ? 1.4 : 160]);
    return values;
  }
  const chart = await yahoo().chart(symbol, {
    period1: start, period2: DateTime.fromISO(end).plus({ days: 1 }).toISODate(), interval: "1d",
  });
  if (currency && chart.meta.currency !== currency) throw new Error("Yahoo price currency differs from the saved security.");
  return chart.quotes.flatMap(({ date, close }) => {
    const day = DateTime.fromJSDate(date, { zone: chart.meta.exchangeTimezoneName }).toISODate();
    return day && day >= start && day <= end && close > 0 ? [[day, close]] : [];
  });
}

module.exports = { history, search };
