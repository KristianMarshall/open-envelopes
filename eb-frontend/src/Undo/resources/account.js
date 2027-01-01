// The account API calls the undo history uses, and its resource (the table is
// `account`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). Deleting an account that transactions use only ends it,
// and restoring one brings it back under its old ID.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

// The row as the API takes it: the balances are derived, and the start
// transaction and net worth setting are managed by the server, and the grid's
// own fields (Settings > Accounts, see accountRows.js) aren't columns
export function accountBody(row) {
  return {
    ...row,
    accountID: row.newRow ? undefined : row.accountID,
    balance: undefined,
    pendingBalance: undefined,
    startTransactionID: undefined,
    accountInNetWorth: undefined,
    newRow: undefined,
    gridRowID: undefined,
    accountType: undefined,
    // The date of a starting balance saved now (the server's clock is UTC)
    today: DateTime.now().toISODate(),
  };
}

// Only what the step changes: the server corrects the starting balance for
// older transactions, so the row's own may be out of date. A balance of 0 tells
// the server to remove the start transaction (the account had no starting
// balance before); one that comes back needs its date
const saveAccount = (row, changed) =>
  fetchWrapper({
    method: "PATCH",
    url: "account",
    body: {
      ...accountBody({ accountID: row.accountID, ...changed }),
      ...("startingBalance" in changed && {
        startingBalance: changed.startingBalance ?? 0,
        startingDate: row.startingDate,
      }),
    },
  });

// A deleted account comes back under its old ID, which transactions reference
const restoreAccount = (row) =>
  fetchWrapper({
    method: "POST",
    url: "account",
    body: {
      ...accountBody(row),
      accountID: row.accountID,
      startingBalance: row.startingBalance ?? undefined,
      accountInNetWorth: row.accountInNetWorth,
    },
  });

export const removeAccount = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "account",
    body: { id: row.accountID, today: DateTime.now().toISODate() },
  });

defineUndoResource("account", {
  idField: "accountID",
  ignoreFields: [
    "newRow",
    "gridRowID",
    "accountType",
    "balance",
    "pendingBalance",
    "startTransactionID",
    "accountInNetWorth",
  ],
  save: saveAccount,
  restore: restoreAccount,
  remove: removeAccount,
  labels: { one: "account", many: "accounts" },
  detail: (row) => row.accountName,
  usedAs: ["accountID"],
  // The server corrects the starting balance for older transactions, so its
  // old value is only right without the later ones
  baseFields: ["startingBalance", "startingDate"],
});
