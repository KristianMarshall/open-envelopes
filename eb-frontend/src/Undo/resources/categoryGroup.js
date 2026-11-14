// The envelope group API call and its undo resource (the table is `catGroup`,
// the name its SSE events carry). Registered when the app starts (see
// `index.js`). Only renames are recorded: the API can't delete a group, so
// adding one can't be undone.
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

// The Dashboard's group rows call the name `Envelope`, Budget Config's
// `categoryName`
export const saveCategoryGroup = (row) =>
  fetchWrapper({
    method: "PATCH",
    url: "category/group",
    body: {
      catGroupID: row.catGroupID,
      catGroupName: row.categoryName ?? row.Envelope,
    },
  });

defineUndoResource("catGroup", {
  idField: "catGroupID",
  ignoreFields: ["newRow", "gridRowID"],
  save: saveCategoryGroup,
  labels: { one: "group", many: "groups" },
});
