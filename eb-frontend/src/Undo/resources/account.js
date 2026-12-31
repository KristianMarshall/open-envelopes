// The account API calls the undo history uses, and its resource (the table is
// `account`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). Deleting an account that transactions use only ends it,
// and restoring one brings it back under its old ID.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { AT_END, defineUndoResource, editRows, getResource, removeRows, restoreRows, showAddedRows } from "../undoResources";
import { push } from "../undoStack";
import { saveTransactionRow } from "./transaction";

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
    investment: undefined,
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

// --- Checking an account against the bank (docs/code/account-check.md) ----

// The step's edit of the last-checked date to today, for editRows
const checkedToday = ({ accountID, accountName, accountCheckedDate }) => ({
  id: `account-${accountID}`,
  row: { accountID, accountName },
  changes: {
    accountCheckedDate: {
      from: accountCheckedDate,
      to: DateTime.now().toISODate(),
    },
  },
});

async function saveCheck(account, correction) {
  const edit = checkedToday(account);
  await editRows(getResource("account"), [edit], "to", "from");
  push({ resource: "account", kind: "check", data: { edit, correction } });
}

/** Saves that an account (a row of GET /api/account/balance) matches the bank today. */
export const markChecked = (account) => saveCheck(account, null);

/**
 * Adds a transaction for what the bank has more (`difference`, below zero for
 * less) in Available to Budget, and saves that the account matches now: one step.
 */
export async function correctAndCheck(account, difference) {
  const saved = await saveTransactionRow({
    newRow: true,
    transactionDate: DateTime.now().toISODate(),
    transactionAmt: difference,
    transactionMemo: "Balance correction",
    accountID: account.accountID,
    categoryID: 1, // Available to Budget
    vendorID: null,
    transactionPending: 0,
  });
  const row = { ...saved, gridRowID: saved.transactionID };
  const correction = { id: row.gridRowID, index: AT_END, row };
  await showAddedRows("transaction", [correction]);
  try {
    await saveCheck(account, correction);
  } catch (error) {
    // Trying again would add it twice
    await removeRows(getResource("transaction"), [correction]).catch(() => {});
    throw error;
  }
}

/** Marks pending transactions (as the API answers them) as cleared, in one step. */
export async function clearTransactions(rows) {
  const entries = rows.map((row) => ({
    id: row.transactionID,
    row: { ...row, transactionPending: 0 },
    changes: { transactionPending: { from: 1, to: 0 } },
  }));
  await editRows(getResource("transaction"), entries, "to", "from");
  push({ resource: "transaction", kind: "edit", data: { entries } });
}

defineUndoResource("account", {
  idField: "accountID",
  ignoreFields: [
    "newRow",
    "gridRowID",
    "investment",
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
  kinds: {
    // A check against the bank: the date it was last checked (`edit`) and the
    // correction it added, if any (`correction`, a transaction's entry)
    check: {
      verb: "check",
      rows: ({ edit }) => [edit.row],
      undo: async (resource, { edit, correction }) => {
        const transactions = getResource("transaction");
        if (correction) await removeRows(transactions, [correction]);
        await editRows(resource, [edit], "from", "to").catch(async (error) => {
          if (correction) await restoreRows(transactions, [correction]);
          throw error;
        });
      },
      redo: async (resource, { edit, correction }) => {
        const transactions = getResource("transaction");
        if (correction) await restoreRows(transactions, [correction]);
        await editRows(resource, [edit], "to", "from").catch(async (error) => {
          if (correction) await removeRows(transactions, [correction]);
          throw error;
        });
      },
      touches: ({ edit, correction }) => [
        { table: "account", id: edit.row.accountID },
        ...(correction
          ? [{ table: "transaction", id: correction.row.transactionID }]
          : []),
      ],
      // Using the account later doesn't depend on its check
      holds: () => [],
    },
  },
});
