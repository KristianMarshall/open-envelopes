// The envelope transfer API calls and their undo resource (the table is
// `categoryTransfer`, the name its SSE events carry). Registered when the app
// starts (see `index.js`).
import { DateTime } from "luxon";
import { transferCardText } from "../../Pages/CatTransfer/transferCardText";
import { fetchWrapper } from "../../utils/api";
import { formatMoney } from "../../utils/common";
import { defineUndoResource } from "../undoResources";

const toISODate = (date) =>
  DateTime.isDateTime(date) ? date.toISODate() : date;

/** Saves a row: a POST for a new one (`newRow`), else a PATCH. */
export async function saveCatTransferRow(updatedRow) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: toISODate(updatedRow.catTranDate),
        newRow: undefined,
        catTranID: undefined,
        gridRowID: undefined,
      },
    });

    updatedRow.newRow = false;
    updatedRow.catTranID = response.insertId;
  } else {
    await fetchWrapper({
      method: "PATCH",
      url: "envelope-transfer",
      body: {
        ...updatedRow,
        catTranDate: toISODate(updatedRow.catTranDate),
        newRow: undefined,
        gridRowID: undefined,
      },
    });
  }
  return updatedRow;
}

// Puts a deleted transfer back under its old ID
const restoreCatTransfer = (row) =>
  fetchWrapper({
    method: "POST",
    url: "envelope-transfer",
    body: {
      ...row,
      catTranDate: toISODate(row.catTranDate),
      newRow: undefined,
      gridRowID: undefined,
    },
  });

export const deleteCatTransfer = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "envelope-transfer",
    body: { id: row.catTranID },
  });

/** Deletes saved rows in one request, all or nothing. */
export const deleteCatTransfers = (rows) =>
  fetchWrapper({
    method: "DELETE",
    url: "envelope-transfer",
    body: { ids: rows.map((row) => row.catTranID) },
  });

defineUndoResource("categoryTransfer", {
  idField: "catTranID",
  ignoreFields: ["newRow", "gridRowID"],
  save: (row) => saveCatTransferRow({ ...row, newRow: false }),
  restore: restoreCatTransfer,
  remove: deleteCatTransfer,
  removeMany: deleteCatTransfers,
  labels: { one: "transfer", many: "transfers" },
  detail: (row, { categoryMap }) =>
    `${transferCardText(row, categoryMap).title} · ${formatMoney(row.catTranAmt)}`,
});
