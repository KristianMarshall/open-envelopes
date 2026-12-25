// The sample budget's Portfolio: the backend's own answers, recorded by
// eb-backend/scripts/samplePortfolio.js into portfolio.json (how to re-record
// it: docs/code/sample-budget.md), with every date moved on by the days since
// it was recorded, so its last day is today. engine.js answers the Portfolio's
// GETs from it whatever date the page asks for: the sample's Portfolio is
// read-only and only shows today.
import { DateTime } from "luxon";
import { rangeStart } from "../Pages/Portfolio/chartOptions";
import recording from "./portfolio.json";

const DATE = /^\d{4}-\d{2}-\d{2}/;

/** `value` with every string that starts with a date moved on by `days`. */
function shifted(value, days) {
  if (typeof value === "string" && DATE.test(value))
    return DateTime.fromISO(value.slice(0, 10)).plus({ days }).toISODate() + value.slice(10);
  if (Array.isArray(value)) return value.map((item) => shifted(item, days));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shifted(item, days)]));
  return value;
}

/**
 * The recording as of `today` (yyyy-MM-dd): `{ snapshot, holdingHistory,
 * accountHistories, balances, accounts }`, the answers of GET portfolio, portfolio/holding-history
 * (all accounts'; `accountHistories` has each account's, by ID),
 * portfolio/balances and portfolio/accounts.
 */
export function samplePortfolio(today) {
  const days = DateTime.fromISO(today).diff(DateTime.fromISO(recording.recordedOn), "days").days;
  const { snapshot, holdingHistory, accountHistories, balances, accounts } = recording;
  return shifted({ snapshot, holdingHistory, accountHistories, balances, accounts }, Math.round(days));
}

// Minutes between the made-up prices within the day, as the server's ranges
const INTERVALS = { "1D": 5, "1W": 30 };
const SESSION_MINUTES = 390; // 9:30 to 4

/**
 * The answer of GET portfolio/price-history for the sample. The recording has
 * no prices of its own, so a day's is the holding's value over its shares
 * (the sample only buys), and within a day the price wanders from the close
 * before to the day's own.
 */
export function samplePriceHistory({ snapshot, holdingHistory }, securityID, range, date) {
  const buys = snapshot.activities.filter(
    (row) => row.securityID === securityID && row.activityType === "buy",
  );
  const sharesOn = (date) =>
    buys.reduce((sum, row) => (row.activityDate <= date ? sum + row.activityQuantity : sum), 0);
  const end = date ?? snapshot.date;
  const all = holdingHistory
    .filter((point) => point[`value${securityID}`] && DateTime.fromISO(point.date).weekday <= 5)
    .map((point) => ({
      date: point.date,
      close: Math.round((point[`value${securityID}`] / sharesOn(point.date)) * 100) / 100,
    }));
  const days = all.filter((day) => day.date <= end);
  const next = all[days.length]?.date ?? null;
  if (!days.length) return { base: null, points: [], next };
  const start = rangeStart(range, end);
  const baseIndex = Math.max(range === "1D" ? days.length - 2 : days.findLastIndex((day) => day.date <= start), 0);
  const base = days[baseIndex];
  const interval = INTERVALS[range];
  if (!interval) return { base, points: days.slice(baseIndex), next };

  const bars = SESSION_MINUTES / interval;
  const points = days.slice(baseIndex + 1).flatMap(({ date, close }, index) => {
    const before = days[baseIndex + index].close;
    const open = DateTime.fromISO(`${date}T09:30`);
    return Array.from({ length: bars }, (_, bar) => {
      const part = bar / (bars - 1);
      // Nothing at either end, so each day meets its closes
      const wander = Math.sin(part * 19) * Math.sin(part * Math.PI) * close * 0.003;
      return {
        at: open.plus({ minutes: bar * interval }).toUTC().toISO(),
        date,
        close: Math.round((before + (close - before) * part + wander) * 100) / 100,
      };
    });
  });
  return { base, points, next };
}
