// The investment account API calls the undo history uses, and its resource
// (the table is `portfolioAccount`, the name its SSE events carry). Registered
// when the app starts (see `index.js`). The rows are Settings > Accounts' grid
// rows (see accountRows.js), so the fields are the grid's names. Deleting only
// marks the account, and restoring brings it back under its old ID.
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

// The row as the API takes it
export const investmentBody = (row) => ({
  portfolioAccountID: row.newRow ? undefined : row.portfolioAccountID,
  portfolioAccountName: row.accountName,
  portfolioAccountHidden: Boolean(row.accountHidden),
});

const saveInvestment = (row) =>
  fetchWrapper({
    method: "PATCH",
    url: "portfolio/accounts",
    body: investmentBody(row),
  });

const restoreInvestment = (row) =>
  fetchWrapper({
    method: "POST",
    url: "portfolio/accounts",
    body: { ...investmentBody(row), portfolioAccountID: row.portfolioAccountID },
  });

export const removeInvestment = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "portfolio/accounts",
    body: { portfolioAccountID: row.portfolioAccountID },
  });

defineUndoResource("portfolioAccount", {
  idField: "portfolioAccountID",
  ignoreFields: ["newRow", "gridRowID", "accountType", "netWorthCatID"],
  save: saveInvestment,
  restore: restoreInvestment,
  remove: removeInvestment,
  labels: { one: "investment account", many: "investment accounts" },
  detail: (row) => row.accountName,
  usedAs: ["portfolioAccountID"],
});
