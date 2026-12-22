// The sample budget's Portfolio: the backend's own answers, recorded by
// eb-backend/scripts/samplePortfolio.js into portfolio.json (how to re-record
// it: docs/code/sample-budget.md), with every date moved on by the days since
// it was recorded, so its last day is today. engine.js answers the Portfolio's
// GETs from it whatever date the page asks for: the sample's Portfolio is
// read-only and only shows today.
import { DateTime } from "luxon";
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
