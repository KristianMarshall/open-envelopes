// The Net Worth settings' switch that leaves a budget account in or out of net
// worth, as an undo resource of its own (it isn't `account`: that one saves
// the whole account row, which the Net Worth page doesn't have). Only edits
// exist. Registered when the app starts (see `index.js`).
import { fetchWrapper } from "../../utils/api";
import { defineUndoResource } from "../undoResources";

defineUndoResource("accountNetWorth", {
  idField: "accountID",
  ignoreFields: [],
  save: (row) =>
    fetchWrapper({
      method: "PATCH",
      url: "account",
      body: {
        accountID: row.accountID,
        accountInNetWorth: Boolean(row.accountInNetWorth),
      },
    }),
  labels: { one: "net worth setting", many: "net worth settings" },
  detail: (row) => row.accountName,
});
