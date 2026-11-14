// Read-only assistant tools for accounts (the Accounts balances).
const { accountTable } = require("../../db/queries");
const { z } = require("./schemas");

module.exports = [
  {
    name: "list_accounts",
    description:
      "All open accounts with their IDs and balances in dollars. balance " +
      "counts cleared transactions only; pendingBalance also counts pending " +
      "ones. Money you own is positive, a credit card or loan is negative.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await accountTable.getAccountBalance()).map((account) => ({
        accountID: account.accountID,
        accountName: account.accountName,
        hidden: Boolean(account.accountHidden),
        balance: account.balance,
        pendingBalance: account.pendingBalance,
      })),
  },
];
