// The envelope group API call and its undo resource (the table is `catGroup`,
// the name its SSE events carry). Registered when the app starts (see
// `index.js`). A deleted group comes back under its old ID (an empty group, so
// nothing references it).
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

const restoreCategoryGroup = (row) =>
  fetchWrapper({
    method: "POST",
    url: "category/group",
    body: {
      catGroupID: row.catGroupID,
      catGroupName: row.categoryName ?? row.Envelope,
    },
  });

export const removeCategoryGroup = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "category/group",
    body: { catGroupID: row.catGroupID },
  });

defineUndoResource("catGroup", {
  idField: "catGroupID",
  ignoreFields: ["newRow", "gridRowID"],
  save: saveCategoryGroup,
  restore: restoreCategoryGroup,
  remove: removeCategoryGroup,
  labels: { one: "group", many: "groups" },
  detail: (row) => row.categoryName ?? row.Envelope,
  usedAs: ["catGroupID"],
});
