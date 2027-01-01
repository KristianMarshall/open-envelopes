// The rows of Settings > Accounts, which lists budget accounts (table
// `account`), loans (table `loan`) and investment accounts (table
// `portfolioAccount`) in one grid. A row has its own ID, `gridRowID`
// ("account-3", "loan-2", "investment-1"), and the names the columns share
// (`accountName`, `accountHidden`, `accountType`); a budget row keeps its
// table's other fields, a loan's its table's row, an investment row its
// `portfolioAccountID` and `netWorthCatID`. The budget and investment
// converters take a whole row or the partial one of an SSE event (only what is
// there is converted).
import { formatMoney } from "../../utils/common";

// `say` is when to pick it, on the phone's dialog
export const ACCOUNT_TYPES = [
  { value: "everyday", label: "Everyday", say: "Chequing, savings, cash, cards" },
  {
    value: "loan",
    label: "Loan",
    say: "Mortgage, car, student loan, or a line of credit you only pay down",
  },
  { value: "investment", label: "Investment", say: "Goes on the Portfolio page" },
];

export const accountTypeLabel = (type) =>
  ACCOUNT_TYPES.find((one) => one.value === type)?.label;

export function toGridAccount(account) {
  const row = {
    ...account,
    gridRowID: `account-${account.accountID}`,
    accountType: "everyday",
  };
  // The database holds booleans as 0/1; the grid's edits make them true/false
  if ("accountHidden" in account) row.accountHidden = Boolean(account.accountHidden);
  return row;
}

export function toGridInvestment(account) {
  const row = {
    gridRowID: `investment-${account.portfolioAccountID}`,
    portfolioAccountID: account.portfolioAccountID,
    accountType: "investment",
  };
  if ("portfolioAccountName" in account) row.accountName = account.portfolioAccountName;
  if ("portfolioAccountHidden" in account)
    row.accountHidden = Boolean(account.portfolioAccountHidden);
  if ("netWorthCatID" in account) row.netWorthCatID = account.netWorthCatID;
  if ("fundingCategoryID" in account)
    row.fundingCategoryID = account.fundingCategoryID;
  return row;
}

export const toGridLoan = (loan) => ({
  gridRowID: `loan-${loan.netWorthCatID}`,
  netWorthCatID: loan.netWorthCatID,
  accountName: loan.netWorthCatName,
  accountHidden: false,
  accountType: "loan",
  loan,
});

/** Budget accounts first, then loans and investment accounts, each by name. */
export function accountGridRows(accounts, loans, investmentAccounts) {
  const byName = (a, b) => a.accountName.localeCompare(b.accountName);
  return [
    ...accounts.map(toGridAccount).sort(byName),
    ...loans.map(toGridLoan).sort(byName),
    ...investmentAccounts.map(toGridInvestment).sort(byName),
  ];
}

/**
 * What a row's card says on a phone: the name, the starting balance of a
 * budget account, and a line of details.
 *
 * @param {object} row - a grid row
 * @param {string|undefined} netWorthName - the Net Worth item an investment
 *   account is linked to
 */
export function accountCardText(row, netWorthName) {
  const details = [
    accountTypeLabel(row.accountType),
    row.loan && `${row.loan.loanRate}%`,
    row.accountHidden && "Hidden",
    !row.loan && netWorthName && `Net Worth: ${netWorthName}`,
  ].filter(Boolean);
  return {
    title: row.accountName,
    amount:
      row.startingBalance == null
        ? ""
        : formatMoney(row.startingBalance),
    details: details.join(" · "),
  };
}

/**
 * Why a typed starting balance can't be saved (undefined: it can). Accounts
 * don't carry debt: what is owed on a card belongs on Net Worth.
 */
export function startingBalanceError(amount) {
  if (Number.isNaN(amount)) return "Enter an amount";
  if (amount < 0)
    return "This can't be below zero. For a card you owe money on, start at $0 and add what you owe on Net Worth.";
  return undefined;
}
