// Assistant tools for accounts: the balances, and changes that need approval.
const { accountTable } = require("../../db/queries");
const { z, rowID, summary } = require("./schemas");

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
  {
    name: "create_account",
    description:
      "Adds an account. startingBalance (dollars; negative for a debt only " +
      "if the user says so) becomes its opening transaction in Available to " +
      "Budget. Returns the new accountID.",
    input: z.object({
      summary,
      accountName: z.string().max(255),
      startingBalance: z.number().optional(),
      accountHidden: z.boolean().optional(),
      accountInNetWorth: z.boolean().optional(),
    }),
    readOnly: false,
    run: async (account, ctx) => {
      const result = await accountTable.createAccount(account, ctx.sourceID);
      return { accountID: result.insertId };
    },
  },
  {
    name: "update_account",
    description:
      "Changes an account: rename it, hide it, include it in net worth, or " +
      "set its starting balance (dollars; 0 removes the opening " +
      "transaction). Send only what changes. accountID comes from " +
      "list_accounts.",
    input: z.object({
      summary,
      accountID: rowID("accountID"),
      accountName: z.string().max(255).optional(),
      startingBalance: z.number().optional(),
      accountHidden: z.boolean().optional(),
      accountInNetWorth: z.boolean().optional(),
    }),
    readOnly: false,
    run: async (account, ctx) => {
      await accountTable.updateAccount(account, ctx.sourceID);
      return { accountID: account.accountID };
    },
  },
  {
    name: "delete_account",
    description:
      "Deletes an account. One with transactions is ended instead (its " +
      "balance leaves the budget through an 'Account deleted' transaction " +
      "and its history stays). accountID comes from list_accounts.",
    input: z.object({ summary, accountID: rowID("accountID") }),
    readOnly: false,
    destructive: true,
    run: async ({ accountID }, ctx) => {
      await accountTable.deleteAccount(accountID, ctx.sourceID);
      return { deleted: true };
    },
  },
];
