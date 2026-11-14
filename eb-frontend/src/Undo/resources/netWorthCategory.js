// The net worth items (assets and liabilities, edited in the Net Worth
// settings) and their undo resource (the table is `netWorthCategory`, the name
// its SSE events carry). Registered when the app starts (see `index.js`).
//
// An item with entries is only marked deleted, and one without is gone. So a
// restore un-deletes the item that is still listed and creates the other one
// again. That gets a new ID, which is written into the step's row so the next
// undo or redo uses it (nothing references an item without entries).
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

async function restoreItem(row) {
  const items = await fetchWrapper({ url: "networth/category" });
  if (items.some((item) => item.netWorthCatID === row.netWorthCatID))
    return fetchWrapper({
      method: "PATCH",
      url: "networth/category",
      body: {
        netWorthCatID: row.netWorthCatID,
        ...fieldsOf(row),
        netWorthCatDeleted: false,
      },
    });
  const { insertId } = await fetchWrapper({
    method: "POST",
    url: "networth/category",
    body: fieldsOf(row),
  });
  row.netWorthCatID = insertId;
}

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
});
