// The net worth entry API calls and their undo resource (the table is
// `netWorth`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). The stored (signed) amount is what is recorded, so undo
// restores it exactly.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { formatMoney, shortDate } from "../../utils/common";
import { defineUndoResource } from "../undoResources";

// The API wants a plain date; a DateTime would be sent as a timestamp with an
// offset and could land on the wrong day
const toPlainDate = (date) =>
  date instanceof DateTime ? date.toISODate() : date;

// POSTs a new entry (or one brought back with its old ID) and PATCHes a saved
// one. `row.newRow` marks a row that was never saved.
export function saveEntry(row, { method, keepID }) {
  return fetchWrapper({
    method,
    url: "networth",
    body: {
      ...row,
      netWorthDate: toPlainDate(row.netWorthDate),
      netWorthID: keepID ? row.netWorthID : undefined,
      newRow: undefined,
    },
  });
}

export const deleteEntry = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "networth",
    body: { id: row.netWorthID },
  });

defineUndoResource("netWorth", {
  idField: "netWorthID",
  ignoreFields: ["newRow"],
  save: (row) => saveEntry(row, { method: "PATCH", keepID: true }),
  restore: (row) => saveEntry(row, { method: "POST", keepID: true }),
  remove: deleteEntry,
  labels: { one: "net worth entry", many: "net worth entries" },
  detail: (row) =>
    `${shortDate(row.netWorthDate)} · ${formatMoney(row.netWorthAmt)}`,
});
