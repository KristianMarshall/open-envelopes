// The envelope API calls the undo history uses, and its resource (the table is
// `category`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). An envelope delete that moved its balance is not recorded
// (see BudgetSettings).
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

// The envelope as the API takes it. A new one has no ID yet (its categoryID
// is a temporary grid ID); a restored one passes `newRow: false` and keeps its
// old ID. The Dashboard's rows call the name `Envelope`
function categoryBody(row) {
  return {
    categoryID: row.newRow ? undefined : row.categoryID,
    categoryName: row.categoryName ?? row.Envelope,
    categoryBudget: row.categoryBudget,
    categoryHidden: row.categoryHidden,
    catGroupID: row.catGroupID,
    timeOpID: row.timeOpID,
  };
}

// POSTs a new envelope (`newRow`) and PATCHes a saved one. Also used by the
// Dashboard and by the Budget Config sidebar (Available to Budget)
export const apiCallUpdateCategory = (updatedRow) =>
  fetchWrapper({
    method: updatedRow.newRow ? "POST" : "PATCH",
    url: "category",
    body: categoryBody(updatedRow),
  });

// A deleted envelope comes back under its old ID, which transactions and
// transfers reference
const restoreCategory = (row) =>
  fetchWrapper({
    method: "POST",
    url: "category",
    body: categoryBody({ ...row, newRow: false }),
  });

export const removeCategory = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "category",
    body: { id: row.categoryID },
  });

defineUndoResource("category", {
  idField: "categoryID",
  ignoreFields: ["newRow", "gridRowID", "moveBalance"],
  save: (row) => apiCallUpdateCategory({ ...row, newRow: false }),
  restore: restoreCategory,
  remove: removeCategory,
  labels: { one: "envelope", many: "envelopes" },
});
