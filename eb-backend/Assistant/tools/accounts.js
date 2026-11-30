// Assistant tools for accounts: the balances, and changes that need approval.
const { accountTable } = require("../../db/queries");
const { z, isoDate, rowID, summary } = require("./schemas");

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
      "Budget, dated startingDate (yyyy-MM-dd, default today; use the " +
      "date the balance is as of, not in the future). Returns the new " +
      "accountID.",
    input: z.object({
      summary,
      accountName: z.string().max(255),
      startingBalance: z.number().optional(),
      startingDate: isoDate("startingDate").optional(),
      accountHidden: z.boolean().optional(),
      accountInNetWorth: z.boolean().optional(),
    }),
    readOnly: false,
    run: async (account, ctx) => {
      const result = await accountTable.createAccount(
        { startingDate: ctx.today, ...account },
        ctx.sourceID
      );
      return { accountID: result.insertId };
    },
  },
  {
    name: "update_account",
    description:
      "Changes an account: rename it, hide it, include it in net worth, or " +
      "set its starting balance (dollars; 0 removes the opening " +
      "transaction). startingDate (yyyy-MM-dd) moves that opening " +
      "transaction's date; the account needs a starting balance already or " +
      "one sent with it. Send only what changes. accountID comes from " +
      "list_accounts.",
    input: z.object({
      summary,
      accountID: rowID("accountID"),
      accountName: z.string().max(255).optional(),
      startingBalance: z.number().optional(),
      startingDate: isoDate("startingDate").optional(),
      accountHidden: z.boolean().optional(),
      accountInNetWorth: z.boolean().optional(),
    }),
    readOnly: false,
    run: async (account, ctx) => {
      await accountTable.updateAccount({ today: ctx.today, ...account }, ctx.sourceID);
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
      await accountTable.deleteAccount(accountID, ctx.today, ctx.sourceID);
      return { deleted: true };
    },
  },
];
