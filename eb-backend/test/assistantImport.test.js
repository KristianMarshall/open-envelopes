// The transaction import (create_transactions), the account's startingDate
// and Got Paid's date. Everything here is refused before the database is
// touched, so no database is needed.
const test = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../Assistant/tools");
const { accountTable, transactionTable } = require("../db/queries");

const byName = (name) => tools.find((tool) => tool.name === name);

test("create_transactions takes 1 to 100 rows, each checked like a single transaction", () => {
  const input = byName("create_transactions").input;
  const row = { date: "2022-12-19", amount: -12.5, accountID: 1, categoryID: 5 };
  const ok = (transactions) =>
    input.safeParse({ summary: "Import", transactions }).success;
  assert.equal(ok([row]), true);
  assert.equal(ok([{ ...row, vendorName: "FreshMart", memo: "m", pending: true }]), true);
  assert.equal(ok(Array(100).fill(row)), true);
  assert.equal(ok([]), false);
  assert.equal(ok(Array(101).fill(row)), false);
  assert.equal(ok([{ ...row, amount: "12" }]), false);
  assert.equal(ok([{ ...row, date: "2022-02-30" }]), false);
  assert.equal(ok([{ ...row, accountID: 0 }]), false);
  assert.equal(ok([{ ...row, vendorName: "x".repeat(256) }]), false);
  assert.equal(input.safeParse({ transactions: [row] }).success, false);
});

test("got_paid and the account tools take their optional dates", () => {
  const paid = byName("got_paid").input;
  assert.equal(paid.safeParse({ summary: "s" }).success, true);
  assert.equal(paid.safeParse({ summary: "s", date: "2022-12-01" }).success, true);
  assert.equal(paid.safeParse({ summary: "s", date: "12/01/2022" }).success, false);
  assert.equal(byName("got_paid_preview").input.safeParse({ date: "2022-12-01" }).success, true);
  for (const name of ["create_account", "update_account"]) {
    const base = { summary: "s", accountName: "A", accountID: 1 };
    const input = byName(name).input;
    assert.equal(input.safeParse({ ...base, startingDate: "2022-10-01" }).success, true, name);
    assert.equal(input.safeParse({ ...base, startingDate: "yesterday" }).success, false, name);
  }
});

test("got_paid refuses a date after today", async () => {
  await assert.rejects(
    byName("got_paid").run({ date: "2022-12-21" }, { today: "2022-12-20", sourceID: "t" }),
    /can't be after today/
  );
});

test("an account's startingDate must be a real date that isn't in the future", async () => {
  for (const startingDate of ["2099-01-01", "2022-02-30", "20/12/2022", 5]) {
    await assert.rejects(
      accountTable.createAccount({ accountName: "A", startingBalance: 5, startingDate }),
      /startingDate/,
      String(startingDate)
    );
    await assert.rejects(
      accountTable.updateAccount({ accountID: 1, startingDate }),
      /startingDate/,
      String(startingDate)
    );
  }
});

test("createTransactions refuses no rows, more than 100 and a bad row", async () => {
  const row = { transactionDate: "2022-12-19", transactionAmt: -5, accountID: 1, categoryID: 5 };
  await assert.rejects(transactionTable.createTransactions([]), /1 to 100/);
  await assert.rejects(transactionTable.createTransactions(Array(101).fill(row)), /1 to 100/);
  await assert.rejects(
    transactionTable.createTransactions([row, { ...row, transactionAmt: "abc" }]),
    /transactionAmt must be a number/
  );
  await assert.rejects(
    transactionTable.createTransactions([{ ...row, accountID: undefined }]),
    /accountID is required/
  );
});
