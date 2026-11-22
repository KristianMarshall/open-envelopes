// Backfills saved daily closes without overwriting manual prices.
const { DateTime } = require("luxon");
const { history } = require("../../Services/prices.service");
const { querySql, transactionWrapper } = require("../db");
const { sendEvent } = require("../../Routes/Events.route");

let refreshInFlight;
const chunkSize = 500;
function dayBefore(date, days) {
  return DateTime.fromISO(date).minus({ days }).toISODate();
}
async function cacheHistory(symbol, start, end, securityID, currency, source) {
  const values = await history(symbol, start, end, currency);
  if (!values.length) throw new Error("No daily closes returned.");
  await transactionWrapper(async (connection) => {
    for (let offset = 0; offset < values.length; offset += chunkSize) {
      const rows = values.slice(offset, offset + chunkSize).map(([date, close]) => [securityID ?? "USD", date, close]);
      if (securityID == null) {
        await querySql("INSERT INTO fxRate (rateCurrency, rateDate, rateToCad) VALUES ? ON DUPLICATE KEY UPDATE rateToCad = VALUES(rateToCad)", [rows], connection);
      } else {
        await querySql("INSERT INTO securityPrice (securityID, priceDate, priceClose) VALUES ? ON DUPLICATE KEY UPDATE priceClose = IF(priceManual, priceClose, VALUES(priceClose))", [rows], connection);
      }
    }
    if (securityID != null) await querySql("UPDATE security SET securityPricesFetched = UTC_TIMESTAMP() WHERE securityID = ?", [securityID], connection);
  });
  sendEvent({ type: "update", table: securityID == null ? "fxRate" : "securityPrice", data: { securityID } }, source);
}

async function refresh(date, force, source) {
  const securities = await querySql(`SELECT s.securityID, s.securitySymbol, s.securityCurrency,
    DATE_FORMAT(MIN(a.activityDate), '%Y-%m-%d') AS firstDate,
    DATE_FORMAT((SELECT MIN(p.priceDate) FROM securityPrice p WHERE p.securityID = s.securityID AND NOT p.priceManual), '%Y-%m-%d') AS firstPrice,
    DATE_FORMAT((SELECT MAX(p.priceDate) FROM securityPrice p WHERE p.securityID = s.securityID AND NOT p.priceManual), '%Y-%m-%d') AS lastPrice,
    COALESCE(TIMESTAMPDIFF(MINUTE, s.securityPricesFetched, UTC_TIMESTAMP()) < 60, 0) AS recent
    FROM security s JOIN portfolioActivity a ON a.securityID = s.securityID
    WHERE a.activityDate <= ? GROUP BY s.securityID ORDER BY s.securityID`, [date]);
  const jobs = [];
  for (const { securitySymbol, securityID, securityCurrency, firstDate, firstPrice, lastPrice, recent } of securities) {
    const backfill = !firstPrice || firstPrice > firstDate;
    if (!force && !backfill && recent && lastPrice >= dayBefore(date, 4)) continue;
    const start = backfill ? dayBefore(firstDate, 7) : dayBefore(lastPrice < date ? lastPrice : date, 7);
    jobs.push({ symbol: securitySymbol, start, securityID, currency: securityCurrency });
  }
  const firstUSD = securities.filter((row) => row.securityCurrency === "USD").map((row) => row.firstDate).sort()[0];
  if (firstUSD) {
    const [{ firstRate, lastRate }] = await querySql("SELECT DATE_FORMAT(MIN(rateDate), '%Y-%m-%d') AS firstRate, DATE_FORMAT(MAX(rateDate), '%Y-%m-%d') AS lastRate FROM fxRate");
    const backfill = !firstRate || firstRate > firstUSD;
    if (force || backfill || lastRate < date) jobs.push({ symbol: "USDCAD=X", start: dayBefore(backfill ? firstUSD : lastRate < date ? lastRate : date, 7) });
  }
  const failed = [];
  for (let index = 0; index < jobs.length; index += 3) {
    await Promise.all(jobs.slice(index, index + 3).map(async ({ symbol, start, securityID, currency }) => {
      try {
        await cacheHistory(symbol, start, date, securityID, currency, source);
      } catch (error) {
        console.warn(`Portfolio price refresh failed for ${symbol}: ${error.message}`);
        failed.push(symbol);
      }
    }));
  }
  return { failed: failed.sort() };
}

function refreshPrices(date, force, source) {
  if (!refreshInFlight) refreshInFlight = refresh(date, force, source).finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

async function saveManualPrice(id, date, close, source) {
  await querySql("INSERT INTO securityPrice (securityID, priceDate, priceClose, priceManual) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE priceClose = VALUES(priceClose), priceManual = 1", [id, date, close]);
  sendEvent({ type: "update", table: "securityPrice", data: { securityID: id } }, source);
  return { ok: true };
}

module.exports = { refreshPrices, saveManualPrice };
