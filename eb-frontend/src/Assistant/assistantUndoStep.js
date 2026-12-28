// Turns the `change` a write tool's result carries (see
// eb-backend/Assistant/tools/recorded.js: `{ table, kind, rows: [{ id, before,
// after }], transferID? }`, rows as the database holds them) into a step for
// the global undo history (`Undo/undoStack.js`), or undefined when nothing
// changed. Pure: no React, no registry. The table is the undo resource's name.
// Tools the backend doesn't record never reach it, since the existing
// resources can't undo them. An import (`kind: "import"`) carries that step's
// own data instead of rows: `{ body, result }`.
import { toGridAccount, toGridInvestment } from "../Pages/Settings/accountRows";
import { AT_END } from "../Undo/undoResources";

// An envelope group's resource saves the name as `categoryName` (it shares
// the grid rows of Budget Config), and an investment account's resource uses
// the rows of Settings > Accounts
const rowOf = {
  catGroup: (row) => ({
    catGroupID: row.catGroupID,
    categoryName: row.catGroupName,
  }),
  portfolioAccount: toGridInvestment,
  account: toGridAccount,
};
const asRow = (table, row) => (rowOf[table] ? rowOf[table](row) : row);
// A grid whose rows have their own ID finds an entry by it
const entryID = (id, row) => row.gridRowID ?? id;

// Worked out by the server, so an undo doesn't write them back
const DERIVED = ["balance", "pendingBalance", "startTransactionID"];

// The fields whose value differs, as an edit entry's `changes`
const changesOf = (before, after) =>
  Object.fromEntries(
    Object.keys(after)
      .filter(
        (field) =>
          !DERIVED.includes(field) &&
          JSON.stringify(before[field]) !== JSON.stringify(after[field]),
      )
      .map((field) => [field, { from: before[field], to: after[field] }]),
  );

export function stepFromChange({
  table,
  kind,
  rows,
  transferID,
  body,
  result,
}) {
  if (kind === "import")
    return { resource: table, kind, data: { body, result } };
  if (kind === "update") {
    const entries = rows
      .map(({ id, before, after }) => {
        const [from, to] = [asRow(table, before), asRow(table, after)];
        return { id: entryID(id, to), row: to, changes: changesOf(from, to) };
      })
      .filter((entry) => Object.keys(entry.changes).length > 0);
    return entries.length > 0
      ? { resource: table, kind: "edit", data: { entries } }
      : undefined;
  }

  // No open grid knows where such a row sits, so its index is "at the end"
  const entries = rows.map(({ id, before, after }) => {
    const row = asRow(table, kind === "create" ? after : before);
    return { id: entryID(id, row), index: AT_END, row };
  });
  if (entries.length === 0) return undefined;
  // An envelope deleted with its balance moved to Available to Budget
  if (kind === "delete" && transferID !== undefined)
    return {
      resource: table,
      kind: "deleteMoved",
      data: { entry: entries[0], transferID },
    };
  return { resource: table, kind, data: { entries } };
}

/** The change in a tool part of a chat message that has finished, if it has one. */
export const changeOfPart = (part) =>
  part.type.startsWith("tool-") && part.state === "output-available"
    ? part.output?.change
    : undefined;

/**
 * The tool call IDs of the changes already finished in these messages, so
 * those aren't pushed as undo steps (a conversation loaded from the server
 * holds changes made earlier; a call still waiting for Approve isn't in it).
 */
export const finishedChangeIds = (messages) =>
  messages.flatMap((message) =>
    message.parts
      .filter((part) => changeOfPart(part))
      .map((part) => part.toolCallId),
  );
