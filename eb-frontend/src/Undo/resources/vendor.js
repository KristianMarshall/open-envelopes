// The vendor API calls the undo history uses, and its resource (the table is
// `vendor`, the name its SSE events carry). Registered when the app starts
// (see `index.js`). A deleted vendor comes back under its old ID, which
// transactions reference.
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

const saveVendor = (row) =>
  fetchWrapper({
    method: "PATCH",
    url: "vendor",
    body: { vendorID: row.vendorID, vendorName: row.vendorName },
  });

const restoreVendor = (row) =>
  fetchWrapper({
    method: "POST",
    url: "vendor",
    body: { vendorID: row.vendorID, vendorName: row.vendorName },
  });

export const removeVendor = (row) =>
  fetchWrapper({
    method: "DELETE",
    url: "vendor",
    body: { vendorID: row.vendorID },
  });

defineUndoResource("vendor", {
  idField: "vendorID",
  ignoreFields: ["newRow"],
  save: saveVendor,
  restore: restoreVendor,
  remove: removeVendor,
  labels: { one: "vendor", many: "vendors" },
  detail: (row) => row.vendorName,
  usedAs: ["vendorID"],
});
