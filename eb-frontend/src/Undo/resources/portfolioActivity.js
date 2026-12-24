// The portfolio activity API calls and their undo resource (the table is
// `portfolioActivity`, the name its SSE events carry). Registered when the
// app starts (see `index.js`).
//
// Every write sends `today` (the user's local date), which the backend needs
// to bring the linked Net Worth entries up to date afterwards.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { shortDate } from "../../utils/common";
import { defineUndoResource } from "../undoResources";
import { ACTIVITY_COLUMNS, toISODate } from "./portfolioActivityColumns";

const ACTIVITY_URL = "portfolio/activity";

const localDate = () => DateTime.now().toISODate();

/** The API's fields among `row`'s, with dates as text */
function activityFields(row) {
  const fields = {};
  for (const column of ACTIVITY_COLUMNS)
    if (row[column] !== undefined) fields[column] = toISODate(row[column]);
  return fields;
}

/**
 * Saves a row: a POST for a new one (`newRow`), else a PATCH. `fields` are
 * what to send (a PATCH may send only what changed; `null` clears a field),
 * all of the row by default. Returns the row as the server has it, keeping
 * the grid's row ID.
 */
export async function savePortfolioActivity(row, fields = row) {
  const isNew = Boolean(row.newRow);
  const saved = await fetchWrapper({
    method: isNew ? "POST" : "PATCH",
    url: ACTIVITY_URL,
    body: {
      ...activityFields(fields),
      ...(!isNew && { activityID: row.activityID }),
      today: localDate(),
    },
  });
  return {
    ...row,
    ...saved,
    newRow: false,
    gridRowID: row.gridRowID ?? saved.activityID,
  };
}

// Puts a deleted activity back under its old ID
const restorePortfolioActivity = (row) =>
  fetchWrapper({
    method: "POST",
    url: ACTIVITY_URL,
    body: {
      ...activityFields(row),
      activityID: row.activityID,
      today: localDate(),
    },
  });

// Puts deleted activities back together, all or nothing (a sale can't come
// back before the buy it needs)
const restorePortfolioActivities = (rows) =>
  fetchWrapper({
    method: "POST",
    url: `${ACTIVITY_URL}/restore`,
    body: {
      rows: rows.map((row) => ({
        ...activityFields(row),
        activityID: row.activityID,
      })),
      today: localDate(),
    },
  });

export const deletePortfolioActivity = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: ACTIVITY_URL,
    body: { activityID: row.activityID, today: localDate() },
  });

/** Deletes saved rows in one request, all or nothing. */
export const deletePortfolioActivities = (rows) =>
  fetchWrapper({
    method: "DELETE",
    url: ACTIVITY_URL,
    body: { ids: rows.map((row) => row.activityID), today: localDate() },
  });

defineUndoResource("portfolioActivity", {
  idField: "activityID",
  // The securities' fields and the day's USD/CAD close come with the API's
  // rows, but aren't the activity's
  ignoreFields: [
    "newRow",
    "gridRowID",
    "securitySymbol",
    "securityName",
    "securityCurrency",
    "activityMarketRate",
  ],
  save: (row) => savePortfolioActivity({ ...row, newRow: false }),
  restore: restorePortfolioActivity,
  restoreMany: restorePortfolioActivities,
  remove: deletePortfolioActivity,
  removeMany: deletePortfolioActivities,
  labels: { one: "portfolio activity", many: "portfolio activities" },
  detail: (row) =>
    [row.securitySymbol, shortDate(row.activityDate)].filter(Boolean).join(" · "),
});
