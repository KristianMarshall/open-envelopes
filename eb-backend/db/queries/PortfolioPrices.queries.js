// Saves daily closes and USD/CAD rates from the price source
// (Services/prices.service.js), and prices typed in by hand. A fetched price
// never replaces a manual one. POST /api/portfolio/refresh calls
// refreshPrices: each security used by an activity is backfilled from a week
// before its first activity, then topped up; the page and the Net Worth sync
// only ever read the saved rows. A USD trade being saved takes its rate from
// here too (usdRateOn), fetching the week's closes first if none is saved
// (fetchUsdRates). Saved closes are real prices (see history), and the
// splits Yahoo lists in a fetched span are saved in securitySplit for the
// Portfolio's note about a split that has no Split activity.
const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { USD_CAD, history } = require("../../Services/prices.service");
const { querySql, transactionWrapper } = require("../db");
const { sendEvent } = require("../../Routes/Events.route");

// Rows per INSERT
const CHUNK_SIZE = 500;
// Symbols fetched at once
const PARALLEL_FETCHES = 3;
// A fetch starts this many days before the newest saved close, to pick up
// late corrections
const OVERLAP_DAYS = 7;
// A security fetched within this many minutes, with a close no older than
// STALE_DAYS, isn't fetched again unless the refresh is forced
const RECENT_MINUTES = 60;
const STALE_DAYS = 4;
// The largest number in a saved split's ratio (SMALLINT UNSIGNED, migration
// 025), as for a Split activity
const MAX_SPLIT_SHARES = 10000;

let refreshInFlight;

const daysBefore = (date, days) =>
  DateTime.fromISO(date).minus({ days }).toISODate();

const earlier = (a, b) => (a < b ? a : b);

/** Saves a security's closes; a manual price on the same date is kept. */
async function saveCloses(securityID, closes, connection) {
  for (let offset = 0; offset < closes.length; offset += CHUNK_SIZE) {
    const rows = closes
      .slice(offset, offset + CHUNK_SIZE)
      .map(([date, close]) => [securityID, date, close]);
    await querySql(
      `INSERT INTO securityPrice (securityID, priceDate, priceClose)
       VALUES ?
       ON DUPLICATE KEY UPDATE
         priceClose = IF(priceManual, priceClose, VALUES(priceClose));`,
      [rows],
      connection
    );
  }
  await querySql(
    `UPDATE security SET securityPricesFetched = UTC_TIMESTAMP()
     WHERE securityID = ?;`,
    [securityID],
    connection
  );
}

/** Saves USD/CAD rates. */
async function saveRates(closes, connection) {
  for (let offset = 0; offset < closes.length; offset += CHUNK_SIZE) {
    const rows = closes
      .slice(offset, offset + CHUNK_SIZE)
      .map(([date, rate]) => ["USD", date, rate]);
    await querySql(
      `INSERT INTO fxRate (rateCurrency, rateDate, rateToCad) VALUES ?
       ON DUPLICATE KEY UPDATE rateToCad = VALUES(rateToCad);`,
      [rows],
      connection
    );
  }
}

/**
 * Saves the splits Yahoo listed for a security, for the page's note about a
 * split that has no Split activity. One whose numbers aren't whole numbers
 * up to MAX_SPLIT_SHARES (a stock dividend) isn't saved; its closes were
 * still turned into real prices.
 */
async function saveSplits(securityID, splits, connection) {
  const whole = (number) =>
    Number.isInteger(number) && number >= 1 && number <= MAX_SPLIT_SHARES;
  const rows = splits
    .filter((split) => whole(split.splitNew) && whole(split.splitOld))
    .map((split) => [securityID, split.date, split.splitNew, split.splitOld]);
  if (!rows.length) return;
  await querySql(
    `INSERT INTO securitySplit (securityID, splitDate, splitNew, splitOld)
     VALUES ?
     ON DUPLICATE KEY UPDATE
       splitNew = VALUES(splitNew), splitOld = VALUES(splitOld);`,
    [rows],
    connection
  );
}

/**
 * Fetches one job's closes up to `end` and saves them (a security's splits
 * too), then tells the open pages. A job is `{ symbol, start, securityID,
 * currency }`, without a securityID for the USD/CAD rate.
 */
async function fetchAndSave(job, end, source) {
  const { closes, splits } = await history(
    job.symbol,
    job.start,
    end,
    job.currency
  );
  if (!closes.length) throw new Error("No daily closes returned.");

  await transactionWrapper(async (connection) => {
    if (job.securityID == null) await saveRates(closes, connection);
    else {
      await saveCloses(job.securityID, closes, connection);
      await saveSplits(job.securityID, splits, connection);
    }
  });
  const table = job.securityID == null ? "fxRate" : "securityPrice";
  sendEvent(
    { type: "update", table, data: { securityID: job.securityID } },
    source
  );
}

/**
 * The securities that activities up to `date` use, with their first
 * activity's date, their oldest and newest fetched close, and whether they
 * were fetched recently. The dates are formatted in SQL, so they compare as
 * text whatever type an aggregate comes back as.
 */
function readUsedSecurities(date) {
  return querySql(
    `SELECT s.securityID, s.securitySymbol, s.securityCurrency,
            DATE_FORMAT(MIN(a.activityDate), '%Y-%m-%d') AS firstDate,
            DATE_FORMAT((SELECT MIN(p.priceDate) FROM securityPrice p
                         WHERE p.securityID = s.securityID
                           AND NOT p.priceManual), '%Y-%m-%d') AS firstPrice,
            DATE_FORMAT((SELECT MAX(p.priceDate) FROM securityPrice p
                         WHERE p.securityID = s.securityID
                           AND NOT p.priceManual), '%Y-%m-%d') AS lastPrice,
            COALESCE(TIMESTAMPDIFF(MINUTE, s.securityPricesFetched,
                                   UTC_TIMESTAMP()) < ?, 0) AS recent
     FROM security s
     JOIN portfolioActivity a ON a.securityID = s.securityID
     WHERE a.activityDate <= ?
     GROUP BY s.securityID
     ORDER BY s.securityID;`,
    [RECENT_MINUTES, date]
  );
}

/**
 * The fetch a security needs, or null: a backfill when its closes don't
 * reach back to its first activity, else a top-up, skipped when it was
 * fetched recently and isn't stale (unless forced).
 */
function securityJob(security, date, force) {
  const { firstDate, firstPrice, lastPrice } = security;
  const job = {
    symbol: security.securitySymbol,
    securityID: security.securityID,
    currency: security.securityCurrency,
  };
  if (!firstPrice || firstPrice > firstDate)
    return { ...job, start: daysBefore(firstDate, OVERLAP_DAYS) };

  const fresh = security.recent && lastPrice >= daysBefore(date, STALE_DAYS);
  if (fresh && !force) return null;
  return { ...job, start: daysBefore(earlier(lastPrice, date), OVERLAP_DAYS) };
}

/**
 * The USD/CAD fetch the USD securities need, or null: a backfill from their
 * first activity, else a top-up when the newest rate is older than `date`
 * (or the refresh is forced).
 */
async function rateJob(securities, date, force) {
  const usdDates = securities
    .filter((security) => security.securityCurrency === "USD")
    .map((security) => security.firstDate)
    .sort();
  if (!usdDates.length) return null;

  const [{ firstRate, lastRate }] = await querySql(
    `SELECT DATE_FORMAT(MIN(rateDate), '%Y-%m-%d') AS firstRate,
            DATE_FORMAT(MAX(rateDate), '%Y-%m-%d') AS lastRate
     FROM fxRate WHERE rateCurrency = 'USD';`
  );
  if (!firstRate || firstRate > usdDates[0])
    return { symbol: USD_CAD, start: daysBefore(usdDates[0], OVERLAP_DAYS) };
  if (!force && lastRate >= date) return null;
  return {
    symbol: USD_CAD,
    start: daysBefore(earlier(lastRate, date), OVERLAP_DAYS),
  };
}

/**
 * Fetches and saves what the securities in use need, a few symbols at a
 * time. A symbol that fails is logged and skipped.
 *
 * @returns {Promise<{failed: string[]}>} The symbols that failed.
 */
async function refresh(date, force, source) {
  const securities = await readUsedSecurities(date);
  const jobs = securities
    .map((security) => securityJob(security, date, force))
    .filter(Boolean);
  const usdCad = await rateJob(securities, date, force);
  if (usdCad) jobs.push(usdCad);

  const failed = [];
  for (let index = 0; index < jobs.length; index += PARALLEL_FETCHES) {
    const batch = jobs.slice(index, index + PARALLEL_FETCHES);
    await Promise.all(
      batch.map(async (job) => {
        try {
          await fetchAndSave(job, date, source);
        } catch (error) {
          console.warn(
            `Portfolio price refresh failed for ${job.symbol}: ${error.message}`
          );
          failed.push(job.symbol);
        }
      })
    );
  }
  return { failed: failed.sort() };
}

/**
 * Refreshes the saved prices up to `date`. While one refresh runs, another
 * call gets the same result instead of fetching again.
 *
 * @param {string} date - The user's local date.
 * @param {boolean} force - Fetch even what was fetched recently.
 * @throws {ApiError} 400 for a date after tomorrow.
 */
async function refreshPrices(date, force, source) {
  if (date > DateTime.now().plus({ days: 1 }).toISODate())
    throw new ApiError(400, "Cannot fetch future prices.");
  if (!refreshInFlight)
    refreshInFlight = refresh(date, force, source).finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/**
 * The USD/CAD close a USD trade on `date` uses: the one on that date, or the
 * newest of the week before it (weekends and holidays have none), else null.
 */
async function usdRateOn(date, connection) {
  const [rate] = await querySql(
    `SELECT rateToCad FROM fxRate
     WHERE rateCurrency = 'USD' AND rateDate <= ?
       AND rateDate >= ? - INTERVAL ? DAY
     ORDER BY rateDate DESC LIMIT 1;`,
    [date, date, OVERLAP_DAYS],
    connection
  );
  return rate?.rateToCad ?? null;
}

/**
 * Fetches and saves the USD/CAD closes that USD trades on `dates` need when
 * usdRateOn has none, in one fetch from the week before the earliest of them
 * to the latest. A failure is only logged: the save then says it has no rate.
 */
async function fetchUsdRates(dates, source) {
  const missing = [];
  for (const date of new Set(dates))
    if ((await usdRateOn(date)) == null) missing.push(date);
  if (!missing.length) return;
  missing.sort();
  try {
    await fetchAndSave(
      { symbol: USD_CAD, start: daysBefore(missing[0], OVERLAP_DAYS) },
      missing.at(-1),
      source
    );
  } catch (error) {
    console.warn(
      `USD/CAD rate fetch failed for ${missing.join(", ")}: ${error.message}`
    );
  }
}

/** A manual price: a number from 0.0001 up to the column's size. */
function closingPrice(value) {
  const valid =
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.0001 &&
    value < 1e10;
  if (!valid) throw new ApiError(400, "Enter a positive closing price.");
  return value;
}

/**
 * Saves a price typed by hand; fetched prices never replace it.
 *
 * @throws {ApiError} 400 when the price isn't a positive number.
 */
async function saveManualPrice(securityID, date, price, source) {
  const close = closingPrice(price);
  await querySql(
    `INSERT INTO securityPrice (securityID, priceDate, priceClose, priceManual)
     VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE priceClose = VALUES(priceClose), priceManual = 1;`,
    [securityID, date, close]
  );
  sendEvent(
    { type: "update", table: "securityPrice", data: { securityID } },
    source
  );
  return { ok: true };
}

module.exports = { refreshPrices, saveManualPrice, usdRateOn, fetchUsdRates };
