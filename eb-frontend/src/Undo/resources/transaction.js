// The transaction API calls and their undo resource. Registered when the app
// starts (see `index.js`), not by the Transactions page: pages load lazily,
// and a step must run while the page isn't open.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

const toISODate = (date) =>
  date instanceof DateTime ? date.toISODate() : date;

/** Saves a row: a POST for a new one (`newRow`), else a PATCH. */
export async function saveTransactionRow(updatedRow) {
  //newRow true = newly created row. newRow false = existing row but updated
  if (updatedRow.newRow) {
    const response = await fetchWrapper({
      method: "POST",
      url: "transaction",
      body: {
        ...updatedRow,
        transactionDate: toISODate(updatedRow.transactionDate),
        vendorID: updatedRow.vendorID || undefined,
        newRow: undefined,
        transactionID: undefined,
        gridRowID: undefined,
        id: undefined,
      },
    });

    updatedRow.newRow = false;
    updatedRow.transactionID = response.insertId;
  } else {
    await fetchWrapper({
      method: "PATCH",
      url: "transaction",
      body: {
        ...updatedRow,
        id: undefined,
        // null clears the vendor (omitting it would leave the old one)
        vendorID: updatedRow.vendorID || null,
        transactionDate: toISODate(updatedRow.transactionDate),
        newRow: undefined,
        gridRowID: undefined,
      },
    });
  }

  return updatedRow;
}

// Re-creates a deleted row under its old ID
const restoreTransaction = (row) =>
  fetchWrapper({
    method: "POST",
    url: "transaction",
    body: {
      ...row,
      transactionDate: toISODate(row.transactionDate),
      vendorID: row.vendorID || undefined,
      newRow: undefined,
      gridRowID: undefined,
      id: undefined,
      skipRowEqualCheck: undefined,
    },
  });

export const deleteTransaction = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "transaction",
    body: { id: row.transactionID },
  });

/** Deletes saved rows in one request, all or nothing. */
export const deleteTransactions = (rows) =>
  fetchWrapper({
    method: "DELETE",
    url: "transaction",
    body: { ids: rows.map((row) => row.transactionID) },
  });

defineUndoResource("transaction", {
  idField: "transactionID",
  ignoreFields: ["newRow", "skipRowEqualCheck", "gridRowID", "id"],
  save: (row) => saveTransactionRow({ ...row, newRow: false }),
  restore: restoreTransaction,
  remove: deleteTransaction,
  removeMany: deleteTransactions,
  labels: { one: "transaction", many: "transactions" },
});
