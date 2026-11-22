// The portfolio activity API and its undo resource.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

const activityBody = (row) => {
  const {
    newRow: _newRow,
    gridRowID: _gridRowID,
    securitySymbol: _securitySymbol,
    securityName: _securityName,
    securityCurrency: _securityCurrency,
    ...body
  } = row;
  if (DateTime.isDateTime(body.activityDate))
    body.activityDate = body.activityDate.toISODate();
  if (DateTime.isDateTime(body.activityBookingDate))
    body.activityBookingDate = body.activityBookingDate.toISODate();
  return body;
};

export async function savePortfolioActivity(row) {
  const isNew = Boolean(row.newRow);
  const saved = await fetchWrapper({
    method: isNew ? "POST" : "PATCH",
    url: "portfolio/activity",
    body: activityBody(row),
  });
  return {
    ...row,
    ...saved,
    newRow: false,
    gridRowID: row.gridRowID ?? saved.activityID,
  };
}

const restorePortfolioActivity = (row) =>
  fetchWrapper({
    method: "POST",
    url: "portfolio/activity",
    body: activityBody(row),
  });

export const deletePortfolioActivity = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "portfolio/activity",
    body: { activityID: row.activityID },
  });

export const deletePortfolioActivities = (rows) =>
  fetchWrapper({
    method: "DELETE",
    url: "portfolio/activity",
    body: { ids: rows.map((row) => row.activityID) },
  });

defineUndoResource("portfolioActivity", {
  idField: "activityID",
  ignoreFields: [
    "newRow",
    "gridRowID",
    "securitySymbol",
    "securityName",
    "securityCurrency",
  ],
  save: (row) => savePortfolioActivity({ ...row, newRow: false }),
  restore: restorePortfolioActivity,
  remove: deletePortfolioActivity,
  removeMany: deletePortfolioActivities,
  labels: { one: "portfolio activity", many: "portfolio activities" },
});
