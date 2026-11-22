// The envelope API calls the undo history uses, and its resource (the table is
// `category`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). Added groups are not recorded (see BudgetSettings).
import { fetchWrapper } from "../../utils/api";
import {
  defineUndoResource,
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
// transfers reference
const restoreCategory = (row) =>
  fetchWrapper({
    method: "POST",
    url: "category",
    body: categoryBody({ ...row, newRow: false }),
  });

// With `row.moveBalance` the server also moves the balance to Available to
// Budget with a transfer, and its ID is left on the row (see `deleteMoved`)
export const removeCategory = async (row) => {
  const response = await fetchWrapper({
    method: "DELETE",
    url: "category",
    body: { id: row.categoryID, moveBalance: row.moveBalance },
  });
  if (row.moveBalance) row.transferID = response.transferID;
};

defineUndoResource("category", {
  idField: "categoryID",
  ignoreFields: ["newRow", "gridRowID", "moveBalance"],
  save: (row) => apiCallUpdateCategory({ ...row, newRow: false }),
  restore: restoreCategory,
  remove: removeCategory,
  labels: { one: "envelope", many: "envelopes" },
  kinds: {
    // An envelope deleted with its balance moved to Available to Budget:
    // `{ entry, transferID }`, the entry as in the row kinds (without
    // `moveBalance`) and the transfer the delete made. Undo restores the
    // envelope and deletes the transfer, so the money is where it was.
    deleteMoved: {
      verb: "delete",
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
  },
});
