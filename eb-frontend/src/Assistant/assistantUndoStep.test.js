import { expect, test } from "vitest";
import { changeOfPart, finishedChangeIds, stepFromChange } from "./assistantUndoStep";
import { AT_END } from "../Undo/undoResources";

const vendor = { vendorID: 7, vendorName: "Costco" };

test("a create becomes a create step with the made row", () => {
  expect(
    stepFromChange({ table: "vendor", kind: "create", rows: [{ id: 7, after: vendor }] }),
  ).toEqual({
    resource: "vendor",
    kind: "create",
    data: { entries: [{ id: 7, index: AT_END, row: vendor }] },
  });
});

test("Got Paid's transfers are one step with an entry each", () => {
  const rows = [1, 2].map((id) => ({ id, after: { catTranID: id } }));
  const step = stepFromChange({ table: "categoryTransfer", kind: "create", rows });
  expect(step.data.entries.map((entry) => entry.id)).toEqual([1, 2]);
});

test("an update keeps only the fields that changed, and no change is no step", () => {
  const after = { ...vendor, vendorName: "Costco Wholesale" };
  const step = stepFromChange({ table: "vendor", kind: "update", rows: [{ id: 7, before: vendor, after }] });
  expect(step.kind).toBe("edit");
  expect(step.data.entries).toEqual([
    { id: 7, row: after, changes: { vendorName: { from: "Costco", to: "Costco Wholesale" } } },
  ]);
  expect(stepFromChange({ table: "vendor", kind: "update", rows: [{ id: 7, before: vendor, after: vendor }] })).toBeUndefined();
});

test("a delete holds the row before; with a moved balance it is a deleteMoved step", () => {
  const rows = [{ id: 7, before: vendor }];
  expect(stepFromChange({ table: "vendor", kind: "delete", rows }).data.entries[0].row).toEqual(vendor);
  const envelope = { id: 3, before: { categoryID: 3, categoryName: "Food" } };
  expect(stepFromChange({ table: "category", kind: "delete", rows: [envelope], transferID: 91 })).toEqual({
    resource: "category",
    kind: "deleteMoved",
    data: { entry: { id: 3, index: AT_END, row: envelope.before }, transferID: 91 },
  });
});

test("a group rename is saved under the name the group resource reads", () => {
  const step = stepFromChange({
    table: "catGroup",
    kind: "update",
    rows: [{ id: 2, before: { catGroupID: 2, catGroupName: "Home" }, after: { catGroupID: 2, catGroupName: "House" } }],
  });
  expect(step.data.entries[0].changes).toEqual({ categoryName: { from: "Home", to: "House" } });
});

test("an investment account's step uses the rows of Settings > Accounts", () => {
  const before = { portfolioAccountID: 3, portfolioAccountName: "TFSA", portfolioAccountHidden: 0, netWorthCatID: null };
  const after = { ...before, portfolioAccountName: "Margin" };
  const edit = stepFromChange({ table: "portfolioAccount", kind: "update", rows: [{ id: 3, before, after }] });
  expect(edit.data.entries[0]).toMatchObject({
    id: "investment-3",
    row: { gridRowID: "investment-3", portfolioAccountID: 3, accountName: "Margin", accountHidden: false },
    changes: { accountName: { from: "TFSA", to: "Margin" } },
  });
  const removed = stepFromChange({ table: "portfolioAccount", kind: "delete", rows: [{ id: 3, before }] });
  expect(removed.data.entries[0]).toMatchObject({ id: "investment-3", index: AT_END, row: { accountName: "TFSA" } });
});

test("an account's step uses the rows of Settings > Accounts and leaves the worked-out fields out", () => {
  const before = { accountID: 2, accountName: "Savings", accountHidden: 0, startTransactionID: 9, startingBalance: 100, startingDate: "2022-09-01", balance: 300, pendingBalance: 300 };
  const after = { ...before, startingBalance: 150, balance: 350, pendingBalance: 350 };
  const edit = stepFromChange({ table: "account", kind: "update", rows: [{ id: 2, before, after }] });
  expect(edit.data.entries[0]).toMatchObject({ id: "account-2", row: { gridRowID: "account-2", accountHidden: false } });
  expect(edit.data.entries[0].changes).toEqual({ startingBalance: { from: 100, to: 150 } });
});

test("an import is the Transactions page's own import step", () => {
  const body = { accountID: 1, postedIDs: [] };
  const result = { transactions: [], transferIDs: [], postedIDs: [] };
  expect(stepFromChange({ table: "transaction", kind: "import", body, result })).toEqual({
    resource: "transaction",
    kind: "import",
    data: { body, result },
  });
});

test("the finished changes of loaded messages are listed, a pending call is not", () => {
  const change = { table: "vendor", kind: "create", rows: [] };
  const done = { type: "tool-create_vendor", toolCallId: "a", state: "output-available", output: { change } };
  const waiting = { type: "tool-create_vendor", toolCallId: "b", state: "approval-requested" };
  const read = { type: "tool-list_vendors", toolCallId: "c", state: "output-available", output: [] };
  const messages = [
    { role: "user", parts: [{ type: "text", text: "add" }] },
    { role: "assistant", parts: [done, waiting, read, { type: "text", text: "ok" }] },
  ];
  expect(finishedChangeIds(messages)).toEqual(["a"]);
});

test("only a finished tool part with a change counts", () => {
  const change = { table: "vendor", kind: "create", rows: [] };
  const done = { type: "tool-create_vendor", state: "output-available", output: { change } };
  expect(changeOfPart(done)).toBe(change);
  expect(changeOfPart({ ...done, state: "input-available" })).toBeUndefined();
  expect(changeOfPart({ type: "tool-list_vendors", state: "output-available", output: [] })).toBeUndefined();
  expect(changeOfPart({ type: "text", text: "hi" })).toBeUndefined();
});
