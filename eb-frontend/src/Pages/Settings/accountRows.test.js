import { afterEach, expect, test } from "vitest";
import {
  accountCardText,
  accountGridRows,
  startingBalanceError,
  toGridAccount,
  toGridInvestment,
  toGridLoan,
} from "./accountRows";
import { setPrivate } from "../../Privacy/privacyMode";

afterEach(() => setPrivate(false));

test("a budget account gets its own row ID and a boolean hidden flag", () => {
  expect(toGridAccount({ accountID: 3, accountName: "Chequing", accountHidden: 1 })).toEqual({
    accountID: 3,
    accountName: "Chequing",
    accountHidden: true,
    gridRowID: "account-3",
    accountType: "everyday",
  });
});

test("an investment account takes the columns' names", () => {
  expect(
    toGridInvestment({
      portfolioAccountID: 2,
      portfolioAccountName: "RRSP",
      portfolioAccountHidden: 0,
      netWorthCatID: 7,
    }),
  ).toEqual({
    gridRowID: "investment-2",
    portfolioAccountID: 2,
    accountType: "investment",
    accountName: "RRSP",
    accountHidden: false,
    netWorthCatID: 7,
  });
});

test("an event's partial row converts only what it holds", () => {
  expect(toGridInvestment({ portfolioAccountID: 2, portfolioAccountName: "New" })).toEqual({
    gridRowID: "investment-2",
    portfolioAccountID: 2,
    accountType: "investment",
    accountName: "New",
  });
  expect(toGridAccount({ accountID: 3, accountName: "New" })).not.toHaveProperty("accountHidden");
});

test("budget accounts come first, then loans and investment accounts, each by name", () => {
  const rows = accountGridRows(
    [
      { accountID: 1, accountName: "Savings" },
      { accountID: 2, accountName: "Chequing" },
    ],
    [{ netWorthCatID: 2, netWorthCatName: "Mortgage", loanRate: 4.79 }],
    [
      { portfolioAccountID: 2, portfolioAccountName: "TFSA" },
      { portfolioAccountID: 1, portfolioAccountName: "RRSP" },
    ],
  );
  expect(rows.map((row) => row.gridRowID)).toEqual([
    "account-2",
    "account-1",
    "loan-2",
    "investment-1",
    "investment-2",
  ]);
});

test("a card says the kind, hidden and the Net Worth link", () => {
  expect(accountCardText({ accountName: "Chequing", accountType: "everyday", startingBalance: 1000 })).toEqual({
    title: "Chequing",
    amount: "$1,000.00",
    details: "Everyday",
  });
  expect(
    accountCardText({ accountName: "TFSA", accountType: "investment", accountHidden: true }, "Investments"),
  ).toEqual({ title: "TFSA", amount: "", details: "Investment · Hidden · Net Worth: Investments" });
});

test("a loan's card says its rate", () => {
  const row = toGridLoan({ netWorthCatID: 2, netWorthCatName: "Mortgage", loanRate: 4.79 });
  expect(accountCardText(row, "Mortgage")).toEqual({ title: "Mortgage", amount: "", details: "Loan · 4.79%" });
});

test("in privacy mode a card's starting balance is hidden", () => {
  setPrivate(true);
  expect(
    accountCardText({ accountName: "Chequing", accountType: "everyday", startingBalance: 1000 }).amount,
  ).toBe("$••••");
});

test("a starting balance can be zero but not below, and says where a card's debt goes", () => {
  expect(startingBalanceError(0)).toBeUndefined();
  expect(startingBalanceError(250)).toBeUndefined();
  expect(startingBalanceError(-350)).toContain("Net Worth");
  expect(startingBalanceError(NaN)).toBe("Enter an amount");
});
