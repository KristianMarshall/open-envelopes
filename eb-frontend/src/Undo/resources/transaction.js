// The transaction API calls and their undo resource. Registered when the app
// starts (see `index.js`), not by the Transactions page: pages load lazily,
// and a step must run while the page isn't open.
import { DateTime } from "luxon";
import { transactionCardText } from "../../Pages/Transactions/transactionCardText";
import { fetchWrapper } from "../../utils/api";
import { formatMoney } from "../../utils/common";
import {
  AT_END,
  defineUndoResource,
  editRows,
  hideRemovedRows,
  removeRows,
  restoreRows,
  showAddedRows,
} from "../undoResources";

const toISODate = (date) =>
  date instanceof DateTime ? date.toISODate() : date;

/**
 * Saves a row: a POST for a new one (`newRow`), else a PATCH.
 * `onCorrected(corrections)` hears which starting balances the server
 * corrected, for a transaction from before its account's balance was entered.
 */
export async function saveTransactionRow(updatedRow, onCorrected) {
  let corrections;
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
    corrections = response.corrections;
  } else {
    ({ corrections } = await fetchWrapper({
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
    }));
  }
  if (corrections?.length) onCorrected?.(corrections);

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

/**
 * Imports a CSV file's transactions (`body` from Import/reviewImport.js), shows
 * them in the open grid and returns the undo step's data: `{ body, result }`,
 * the request and the server's answer.
 */
export async function importTransactions(body) {
  const result = await fetchWrapper({
    method: "POST",
    url: "transaction/import",
    body,
  });
  await showAddedRows(
    "transaction",
    result.transactions.map((row) => ({
      row: { ...row, newRow: false }, // the tint of a row just added
      index: AT_END,
    })),
  );
  return { body, result };
}

defineUndoResource("transaction", {
  idField: "transactionID",
  ignoreFields: ["newRow", "skipRowEqualCheck", "gridRowID", "id"],
  save: (row) => saveTransactionRow({ ...row, newRow: false }),
  restore: restoreTransaction,
  remove: deleteTransaction,
  removeMany: deleteTransactions,
  labels: { one: "transaction", many: "transactions" },
  detail: (row, names) =>
    `${transactionCardText(row, { ...names, accountMap: {} }).title} · ${formatMoney(row.transactionAmt)}`,
  usedAs: ["transactionID"],
  kinds: {
    // A CSV import: its transactions, the transfers that cover history and the
    // starting balance, which the server adds and takes back together
    import: {
      describe: ({ result }) =>
        result.transactions.length === 1
          ? "import 1 transaction"
          : `import ${result.transactions.length} transactions`,
      undo: async (_resource, { body, result }) => {
        await fetchWrapper({
          method: "DELETE",
          url: "transaction/import",
          body: {
            accountID: body.accountID,
            transactionIDs: result.transactions.map((row) => row.transactionID),
            transferIDs: result.transferIDs,
            startTransactionID: result.startTransactionID,
            postedIDs: result.postedIDs,
            checkedBefore: result.checkedBefore,
          },
        });
        hideRemovedRows("transaction", result.transactions);
      },
      // The same transactions come back under their old IDs
      redo: async (_resource, data) => {
        const { result } = await importTransactions({
          ...data.body,
          rows: data.result.transactions,
        });
        data.result = result;
      },
      touches: ({ body, result }) => [
        ...result.transactions.map((row) => ({
          table: "transaction",
          id: row.transactionID,
        })),
        ...result.transferIDs.map((id) => ({
          table: "categoryTransfer",
          id,
        })),
        // The import counted as a check of the account
        ...(result.checkedBefore !== undefined
          ? [{ table: "account", id: body.accountID }]
          : []),
      ],
      // The pending transactions it cleared aren't in `touches`: the server
      // tells this tab about them too, which would drop the step. A starting
      // balance it added is worked out from all of the account's transactions
      holds: ({ body, result }) => [
        ...result.postedIDs.map((id) => ({ table: "transaction", id })),
        ...(result.startTransactionID
          ? [{ table: "account", id: body.accountID }]
          : []),
      ],
    },
    // Split: the original with its amount halved (`edit`) and the new row
    // (`create`), each an entry as in the row kinds. All or nothing.
    split: {
      verb: "split",
      rows: ({ edit }) => [edit.row],
      undo: async (resource, { edit, create }) => {
        await removeRows(resource, [create]);
        await editRows(resource, [edit], "from", "to").catch(async (error) => {
          await restoreRows(resource, [create]);
          throw error;
        });
      },
      redo: async (resource, { edit, create }) => {
        await editRows(resource, [edit], "to", "from");
        await restoreRows(resource, [create]).catch(async (error) => {
          await editRows(resource, [edit], "from", "to");
          throw error;
        });
      },
      touches: ({ edit, create }) =>
        [edit, create].map((entry) => ({
          table: "transaction",
          id: entry.row.transactionID,
        })),
    },
  },
});
