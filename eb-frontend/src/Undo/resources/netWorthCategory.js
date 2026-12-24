// The net worth items (assets and liabilities, edited in the Net Worth
// settings) and their undo resource (the table is `netWorthCategory`, the name
// its SSE events carry). Registered when the app starts (see `index.js`).
// A deleted item comes back under its old ID (the server un-deletes an item
// that was only marked deleted, and re-creates one that was removed).
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

const fieldsOf = (row) => ({
  netWorthCatName: row.netWorthCatName,
  netWorthCatType: row.netWorthCatType,
  netWorthCatHidden: Boolean(row.netWorthCatHidden),
});

const saveItem = (row) =>
  fetchWrapper({
    method: "PATCH",
    url: "networth/category",
    body: { netWorthCatID: row.netWorthCatID, ...fieldsOf(row) },
  });

const restoreItem = (row) =>
  fetchWrapper({
    method: "POST",
    url: "networth/category",
    body: { netWorthCatID: row.netWorthCatID, ...fieldsOf(row) },
  });

const removeItem = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "networth/category",
    body: { id: row.netWorthCatID },
  });

defineUndoResource("netWorthCategory", {
  idField: "netWorthCatID",
  ignoreFields: [],
  save: saveItem,
  restore: restoreItem,
  remove: removeItem,
  labels: { one: "asset or liability", many: "assets and liabilities" },
  detail: (row) => row.netWorthCatName,
  usedAs: ["netWorthCatID"],
});
