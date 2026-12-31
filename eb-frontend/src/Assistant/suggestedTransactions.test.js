import { expect, test } from "vitest";
import { DateTime } from "luxon";
import { buildMap } from "../utils/common";
import { describeSuggestions } from "./suggestedTransactions";

const accounts = [{ accountID: 1, accountName: "Chequing" }];
const categories = [
  { categoryID: 1, categoryName: "Available to Budget" },
  { categoryID: 3, categoryName: "Bills" },
  { categoryID: 4, categoryName: "Rent" },
];
const vendors = [{ vendorID: 1, vendorName: "Hydro" }];
const lookups = (suggestionSettings) => ({
  accounts,
  categories,
  vendors,
  accountMap: buildMap(accounts, "accountID"),
  categoryMap: buildMap(categories, "categoryID"),
  vendorMap: buildMap(vendors, "vendorID"),
  timeOptions: [],
  suggestionSettings: { daysAhead: 14, refusals: [], ...suggestionSettings },
});

let nextID = 1;
const monthly = (day, amounts, values) =>
  amounts.map((transactionAmt, index) => ({
    transactionID: nextID++,
    transactionDate: `2026-0${index + 1}-${day}`,
    transactionAmt,
    accountID: 1,
    transactionPending: 0,
    ...values,
  }));
const transactions = [
  ...monthly("20", [-60, -95, -70, -88], { categoryID: 3, vendorID: 1 }),
  ...monthly("16", [-900, -900, -900, -900], {
    categoryID: 4,
    vendorID: null,
    transactionMemo: "Rent",
  }),
];
const now = DateTime.fromISO("2026-05-10T09:00");

test("a suggestion comes with the row create_transactions takes", () => {
  expect(describeSuggestions(transactions, lookups(), now)).toEqual({
    daysAhead: 14,
    suggestions: [
      {
        suggestionKey: "mrent:c4:a1:-",
        name: "Rent",
        reason: "Every month",
        amountVaries: false,
        envelope: "Rent",
        account: "Chequing",
        transaction: {
          date: "2026-05-16",
          amount: -900,
          accountID: 1,
          categoryID: 4,
          memo: "Rent",
          pending: true,
        },
      },
      {
        suggestionKey: "v1:c3:a1:-",
        name: "Hydro",
        reason: "Every month",
        amountVaries: true,
        envelope: "Bills",
        account: "Chequing",
        transaction: {
          date: "2026-05-20",
          amount: -88,
          accountID: 1,
          categoryID: 3,
          vendorName: "Hydro",
          pending: true,
        },
      },
    ],
    skipped: [],
  });
});

test("what was said no to is listed apart, until its date is long past", () => {
  const refusal = (suggestionKey, suggestionDate) => ({
    suggestionKey,
    suggestionDate,
    suggestionName: "One",
  });
  const refusals = [
    refusal("mrent:c4:a1:-", "2026-05-16"),
    refusal("v1:c3:a1:-", null),
    refusal("mrent:c4:a1:-", "2026-04-16"),
  ];
  const { suggestions, skipped } = describeSuggestions(
    transactions,
    lookups({ refusals }),
    now,
  );
  expect(suggestions).toEqual([]);
  expect(skipped).toEqual([
    { suggestionKey: "mrent:c4:a1:-", name: "One", date: "2026-05-16" },
    { suggestionKey: "v1:c3:a1:-", name: "One", date: null },
  ]);
});

test("nothing while suggestions are off", () => {
  expect(
    describeSuggestions(transactions, lookups({ daysAhead: 0 }), now),
  ).toEqual({ daysAhead: 0, suggestions: [], skipped: [] });
});
