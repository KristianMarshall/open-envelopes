// The envelope API calls the undo history uses, and its resource (the table is
// `category`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). Added groups are not recorded (see BudgetSettings), except
// the getting-started checklist's starter set, one `starter` step.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import {
  defineUndoResource,
  editRows,
  getResource,
  removeRows,
  restoreRows,
} from "../undoResources";
import { deleteCatTransfer } from "./categoryTransfer";

// The envelope as the API takes it. A new one has no ID yet (its categoryID
// is a temporary grid ID); a restored one passes `newRow: false` and keeps its
// old ID. The Dashboard's rows call the name `Envelope` and have no budget
// formula (left undefined, so the API leaves it alone)
function categoryBody(row) {
  return {
    categoryID: row.newRow ? undefined : row.categoryID,
    categoryName: row.categoryName ?? row.Envelope,
    categoryBudget: row.categoryBudget,
    categoryBudgetFormula: row.categoryBudgetFormula,
    categoryHidden: row.categoryHidden,
    catGroupID: row.catGroupID,
    timeOpID: row.timeOpID,
    // Available to Budget's: the pay's
    payDate: row.payDate,
    payBonus: row.payBonus,
    payDateAsked: row.payDateAsked,
  };
}

// POSTs a new envelope (`newRow`) and PATCHes a saved one. Also used by the
// Dashboard and by the Budget Config sidebar (Available to Budget)
export const apiCallUpdateCategory = (updatedRow) =>
  fetchWrapper({
    method: updatedRow.newRow ? "POST" : "PATCH",
    url: "category",
    body: categoryBody(updatedRow),
  });

// A deleted envelope comes back under its old ID, which transactions and
// transfers reference. If its group is gone the server puts it in "No Group",
// so the row takes the group from the answer
const restoreCategory = async (row) => {
  const response = await fetchWrapper({
    method: "POST",
    url: "category",
    body: categoryBody({ ...row, newRow: false }),
  });
  row.catGroupID = response.catGroupID;
};

// With `row.moveBalance` the server also moves the balance to Available to
// Budget with a transfer, and its ID is left on the row (see `deleteMoved`)
export const removeCategory = async (row) => {
  const response = await fetchWrapper({
    method: "DELETE",
    url: "category",
    body: {
      id: row.categoryID,
      moveBalance: row.moveBalance,
      today: DateTime.now().toISODate(), // the transfer's date
    },
  });
  if (row.moveBalance) row.transferID = response.transferID;
};

// Available to Budget: its budget is the pay, its frequency how often
const PAY_CATEGORY_ID = 1;

/**
 * The starter set's entries (the `starter` step's data, `{ groups, entries }`)
 * in Budget Config's order: each group's heading, then its envelopes, as
 * `[resource name, entry]`. Rows are restored and shown in this order, so
 * each envelope lands under its own heading.
 */
export const starterOrder = ({ groups, entries }) =>
  groups.flatMap((group) => [
    ["catGroup", group],
    ...entries
      .filter((entry) => entry.row.catGroupID === group.row.catGroupID)
      .map((entry) => ["category", entry]),
  ]);

// Redo of the starter set: the groups come back before their envelopes (an
// envelope needs its group); a failure part-way takes back what was restored
async function restoreStarter(data) {
  const done = [];
  try {
    for (const [name, entry] of starterOrder(data)) {
      await restoreRows(getResource(name), [entry]);
      done.push([name, entry]);
    }
  } catch (error) {
    for (const [name, entry] of done.reverse())
      await removeRows(getResource(name), [entry]).catch(() => {}); // best effort
    throw error;
  }
}

async function changePay(resource, { pay, entries }, side, otherSide) {
  await resource.save({ categoryID: PAY_CATEGORY_ID, ...pay[side] });
  await editRows(resource, entries, side, otherSide).catch(async (error) => {
    await resource.save({ categoryID: PAY_CATEGORY_ID, ...pay[otherSide] });
    throw error;
  });
}

defineUndoResource("category", {
  idField: "categoryID",
  ignoreFields: ["newRow", "gridRowID", "moveBalance"],
  save: (row) => apiCallUpdateCategory({ ...row, newRow: false }),
  restore: restoreCategory,
  remove: removeCategory,
  labels: { one: "envelope", many: "envelopes" },
  detail: (row) => row.categoryName ?? row.Envelope,
  usedAs: ["categoryID", "fromCategoryID", "toCategoryID"],
  kinds: {
    // A change of the pay (Available to Budget's budget, frequency or
    // paydays, saved from Budget Config's sidebar or "Is this your regular
    // payday?") with the formula envelopes it changed: `{ pay: { from, to }, entries }`, `pay` the fields that changed and
    // `entries` as in the row kinds (an edit of each envelope's budget). The
    // pay row isn't in the grid, so it is saved here and the entries go through
    // `editRows`; a failure part-way puts the pay back.
    payChange: {
      verb: "change pay",
      describe: ({ entries }) =>
        entries.length === 0
          ? "change pay"
          : `change pay and update ${entries.length} ${entries.length === 1 ? "budget" : "budgets"}`,
      holds: () => [], // like an edit
      undo: (resource, data) => changePay(resource, data, "from", "to"),
      redo: (resource, data) => changePay(resource, data, "to", "from"),
      touches: ({ entries }) => [
        { table: "category", id: PAY_CATEGORY_ID },
        ...entries.map((entry) => ({
          table: "category",
          id: entry.row.categoryID,
        })),
      ],
    },
    // An envelope deleted with its balance moved to Available to Budget:
    // `{ entry, transferID }`, the entry as in the row kinds (without
    // `moveBalance`) and the transfer the delete made. Undo restores the
    // envelope and deletes the transfer, so the money is where it was.
    deleteMoved: {
      verb: "delete",
      rows: ({ entry }) => [entry.row],
      undo: async (resource, { entry, transferID }) => {
        await restoreRows(resource, [entry]);
        await deleteCatTransfer({ catTranID: transferID }).catch(
          async (error) => {
            await removeRows(resource, [entry]);
            throw error;
          },
        );
      },
      // The delete makes a new transfer, so the step's ID is updated
      redo: async (resource, data) => {
        const entry = {
          ...data.entry,
          row: { ...data.entry.row, moveBalance: true },
        };
        await removeRows(resource, [entry]);
        data.transferID = entry.row.transferID;
      },
      touches: ({ entry, transferID }) => [
        { table: "category", id: entry.row.categoryID },
        { table: "categoryTransfer", id: transferID },
      ],
    },
    // The getting-started checklist's starter envelopes with their groups
    // (POST category/starter): `{ groups, entries }`, entries as in the row
    // kinds, `groups` the `catGroup` resource's. Undo deletes the envelopes,
    // then the groups (which must be empty); redo restores both under their
    // old IDs.
    starter: {
      verb: "add starter envelopes",
      describe: () => "add starter envelopes",
      undo: async (resource, { groups, entries }) => {
        await removeRows(resource, entries);
        await removeRows(getResource("catGroup"), groups).catch(
          async (error) => {
            await restoreRows(resource, entries);
            throw error;
          },
        );
      },
      redo: (_resource, data) => restoreStarter(data),
      touches: ({ groups, entries }) => [
        ...entries.map((entry) => ({
          table: "category",
          id: entry.row.categoryID,
        })),
        ...groups.map((group) => ({
          table: "catGroup",
          id: group.row.catGroupID,
        })),
      ],
    },
  },
});
