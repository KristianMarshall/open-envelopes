// The loan API calls and their undo resource (the table is `loan`, the name its
// SSE events carry; docs/code/loans.md). Registered when the app starts (see
// `index.js`). A loan's row is the item's ID, name and terms; its balance is
// worked out (utils/loan.js), and a check of it is an ordinary Net Worth entry.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import {
  AT_END,
  changesOf,
  defineUndoResource,
  eachOrRevert,
  getResource,
  hideRemovedRows,
  showAddedRows,
} from "../undoResources";
import { push } from "../undoStack";

// The memo of an entry made by checking a loan's balance
export const CHECKED_MEMO = "Checked";

const send = (method, body) =>
  fetchWrapper({ method, url: "networth/loan", body });

const removeLoan = ({ netWorthCatID }) => send("DELETE", { netWorthCatID });

const entryOf = (row) => ({ id: row.netWorthCatID, index: AT_END, row });

/**
 * Sets up a loan and records it as one step. `item` is the Net Worth item to
 * use; without one a new liability called `name` is made. `owed` is what is
 * owed today, `terms` the loan's own columns.
 */
export async function setUpLoan({ item, name, owed, terms }) {
  const today = DateTime.now().toISODate();
  const { netWorthCatID, netWorthID } = await send("POST", {
    ...terms,
    ...(item
      ? { netWorthCatID: item.netWorthCatID }
      : { netWorthCatName: name }),
    owed,
    date: today,
  });
  const entry = {
    netWorthID,
    netWorthDate: today,
    netWorthAmt: -owed,
    netWorthCatID,
    netWorthMemo: CHECKED_MEMO,
  };
  const newItem = {
    netWorthCatID,
    netWorthCatName: name,
    netWorthCatType: "liability",
    netWorthCatHidden: 0,
    netWorthCatDeleted: 0,
  };
  const loan = {
    netWorthCatID,
    netWorthCatName: item?.netWorthCatName ?? name,
    ...terms,
  };
  await showAddedRows("netWorth", [{ row: entry, index: AT_END }]);
  push({
    resource: "loan",
    kind: "setUp",
    data: {
      parts: [
        ...(item ? [] : [{ table: "netWorthCategory", row: newItem }]),
        { table: "netWorth", row: entry },
        { table: "loan", row: loan },
      ],
    },
  });
}

/** Saves a loan's changed terms (`loan` is its row) and records the edit. */
export async function changeLoan(loan, terms) {
  const saved = { ...loan, ...terms };
  const changes = changesOf("loan", saved, loan);
  if (Object.keys(changes).length === 0) return;
  await send("PATCH", { netWorthCatID: loan.netWorthCatID, ...terms });
  push({
    resource: "loan",
    kind: "edit",
    data: { entries: [{ ...entryOf(saved), changes }] },
  });
}

/** Stops working out a loan's balance: its item and entries stay. */
export async function stopLoan(loan) {
  await removeLoan(loan);
  push({ resource: "loan", kind: "delete", data: { entries: [entryOf(loan)] } });
}

const removePart = async ({ table, row }) => {
  await getResource(table).remove(row);
  hideRemovedRows(table, [row]);
};
const restorePart = async ({ table, row }) => {
  await getResource(table).restore(row);
  await showAddedRows(table, [{ row, index: AT_END }]);
};

defineUndoResource("loan", {
  idField: "netWorthCatID",
  ignoreFields: ["netWorthCatName"],
  save: ({ netWorthCatID }, changed) =>
    send("PATCH", { netWorthCatID, ...changed }),
  restore: (row) => send("POST", { ...row, netWorthCatName: undefined }),
  remove: removeLoan,
  labels: { one: "loan", many: "loans" },
  detail: (row) => row.netWorthCatName,
  kinds: {
    // A loan set up with what is owed: `{ parts: [{ table, row }] }`, the rows
    // it added in order: the item (when it is a new one), the entry, the loan
    setUp: {
      verb: "set up",
      rows: ({ parts }) => [parts.at(-1).row],
      undo: (_resource, { parts }) =>
        eachOrRevert([...parts].reverse(), removePart, restorePart),
      redo: (_resource, { parts }) =>
        eachOrRevert(parts, restorePart, removePart),
      touches: ({ parts }) =>
        parts.map(({ table, row }) => ({
          table,
          id: row[getResource(table).idField],
        })),
    },
  },
});
