// Read-only assistant tools for the report pages: Net Worth and Account
// Reports.
const { DateTime } = require("luxon");
const { accountTable, reports } = require("../../db/queries");
const { z, isoDate } = require("./schemas");

module.exports = [
  {
    name: "net_worth",
    description:
      "Net worth history for the 12 months ending with the month of `date` " +
      "(default today), in dollars. series lists what is counted (accounts " +
      "and hand-entered assets or liabilities, each with a key). Each month " +
      "has assets (positive), liabilities (negative, money owed), net (their " +
      "sum) and values per series key; the last month is the current state.",
    input: z.object({ date: isoDate("date").optional() }),
    readOnly: true,
    run: ({ date }, ctx) =>
      reports.getNetWorthReport(DateTime.fromISO(date ?? ctx.today)),
  },
  {
    name: "account_reports",
    description:
      "What the Account Reports page shows, per account per month " +
      "(yyyy-MM), for the `months` months (default 12, at most 60) ending " +
      "with the month of `endDate` (default today). activity: income " +
      "(positive) and expenses (negative) in dollars; account transfers and " +
      "opening balances are excluded. balances: the account's balance at " +
      "that month's end.",
    input: z.object({
      endDate: isoDate("endDate").optional(),
      months: z.number().int().min(1).max(60).optional(),
    }),
    readOnly: true,
    run: async ({ endDate, months = 12 }, ctx) => {
      const end = DateTime.fromISO(endDate ?? ctx.today);
      const firstMonth = end.minus({ months: months - 1 }).toFormat("yyyy-MM");
      const [accounts, activity, balances] = await Promise.all([
        accountTable.getAccounts(),
        reports.getAccountActivityReportByAccount(end),
        reports.getAccountBalanceReportByAccount(end),
      ]);
      const names = new Map(
        accounts.map((account) => [account.accountID, account.accountName])
      );
      const lean = (rows, field) =>
        rows
          .filter((row) => row.date >= firstMonth)
          .map((row) => ({
            account: names.get(row.accountID),
            month: row.date,
            ...Object.fromEntries(field.map((name) => [name, row[name]])),
          }));
      return {
        activity: lean(activity, ["income", "expenses"]),
        balances: lean(balances, ["accountBalance"]),
      };
    },
  },
];
