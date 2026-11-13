import { expect, test } from "vitest";
import { transactionCardText } from "./transactionCardText";
import { shortDate } from "../../utils/common";

const maps = {
  categoryMap: { 5: { categoryName: "Groceries" } },
  accountMap: { 1: { accountName: "Chequing" } },
  vendorMap: { 9: { vendorName: "FreshMart" } },
};
const row = {
  transactionDate: "2022-12-17",
  categoryID: 5,
  accountID: 1,
  vendorID: 9,
  transactionMemo: "Holiday baking",
};
const date = shortDate("2022-12-17");

test("the vendor is the title, and the details are date, envelope, account", () => {
  expect(transactionCardText(row, maps)).toEqual({
    title: "FreshMart",
    details: `${date} · Groceries · Chequing`,
  });
});

test("without a vendor the memo is the title", () => {
  for (const vendorID of [null, undefined, "", 404])
    expect(transactionCardText({ ...row, vendorID }, maps)).toEqual({
      title: "Holiday baking",
      details: `${date} · Groceries · Chequing`,
    });
});

test("without a vendor or memo the envelope is the title, and isn't repeated below", () => {
  for (const transactionMemo of [null, undefined, ""])
    expect(
      transactionCardText({ ...row, vendorID: null, transactionMemo }, maps),
    ).toEqual({ title: "Groceries", details: `${date} · Chequing` });
});

test("names that can't be found are left out", () => {
  expect(
    transactionCardText(
      { ...row, vendorID: null, transactionMemo: null, categoryID: 404, accountID: 404 },
      maps,
    ),
  ).toEqual({ title: "No vendor or memo", details: date });
});
