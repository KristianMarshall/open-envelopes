// Wraps a write tool's run() so its result also carries what the browser's
// undo history needs: `change: { table, kind, rows: [{ id, before, after }] }`
// with the rows as the database holds them (before is missing for a create,
// after for a delete). The panel turns it into an undo step (see
// eb-frontend/src/Assistant/assistantUndoStep.js). A tool that can't be
// undone with the existing undo resources isn't wrapped.
const { querySql } = require("../../db/db");
const { tablePrimaryKeys } = require("../../db/constants");
const { accountTable, loanTable } = require("../../db/queries");

// An account's starting balance is a transaction, so its row is the one
// Settings > Accounts shows. `accountNetWorth` is the undo resource of the
// account's net worth switch, which that page doesn't save.
const accountRows = async (ids) =>
  (await accountTable.getSettings()).filter((row) => ids.includes(row.accountID));
// A loan's row has its item's name, for the undo button
const loanRows = async (ids) =>
  (await loanTable.getLoans()).filter((row) => ids.includes(row.netWorthCatID));
const rowReaders = {
  account: accountRows,
  accountNetWorth: accountRows,
  loan: loanRows,
};
const idFields = { ...tablePrimaryKeys, accountNetWorth: "accountID" };

const readRows = async (table, ids) => {
  if (ids.length === 0) return [];
  if (rowReaders[table]) return rowReaders[table](ids);
  return querySql("SELECT * FROM ?? WHERE ?? IN (?);", [
    table,
    idFields[table],
    ids,
  ]);
};

/**
 * @param {string} table - The table, as the undo resources name it
 * @param {"create"|"update"|"delete"} kind
 * @param {(args, result) => number|number[]} idsOf - The changed rows' IDs.
 *   Called with the arguments only (before the change) for an update or
 *   delete, and with the result too for the rows to read afterwards
 * @param {Function} run - The tool's run(args, ctx), resolving to an object.
 *   A `transferID` in it moves into the change (an envelope deleted with its
 *   balance moved).
 */
const recorded = (table, kind, idsOf, run) => async (args, ctx) => {
  const toList = (ids) => [ids].flat();
  const beforeRows =
    kind === "create" ? [] : await readRows(table, toList(idsOf(args)));
  const raw = await run(args, ctx);
  const { transferID, ...result } = raw;
  const ids = toList(idsOf(args, raw));
  const afterRows = kind === "delete" ? [] : await readRows(table, ids);
  const idField = idFields[table];
  const find = (rows, id) => rows.find((row) => row[idField] === id);
  const change = {
    table,
    kind,
    rows: ids.map((id) => ({
      id,
      before: find(beforeRows, id),
      after: find(afterRows, id),
    })),
  };
  if (transferID !== undefined) change.transferID = transferID;
  return { ...result, change };
};

module.exports = { recorded };
