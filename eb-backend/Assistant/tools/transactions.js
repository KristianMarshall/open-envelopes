// Read-only assistant tools for transactions: a filtered list and a summary.
const { transactionTable } = require("../../db/queries");
const { z, isoDate, rowID, limit } = require("./schemas");

const AMOUNTS =
  "Amounts are dollars: money coming in is positive, money spent is negative " +
  "(an expense of $12.50 is -12.50). ";

const filters = {
  from: isoDate("from").optional().describe("First day to include, yyyy-MM-dd."),
  to: isoDate("to").optional().describe("Last day to include, yyyy-MM-dd."),
  accountID: rowID("accountID").optional(),
  categoryID: rowID("categoryID").optional().describe("An envelope's ID."),
  vendorID: rowID("vendorID").optional(),
};

module.exports = [
  {
    name: "find_transactions",
    description:
      "Finds transactions, newest first. " +
      AMOUNTS +
      "All filters are optional and combine with AND. text matches the memo " +
      "or the vendor name. minAmount and maxAmount compare the signed amount " +
      "(maxAmount -100 finds spending of $100 or more). Returns rows (at " +
      "most limit) plus matched (how many transactions matched in all) and " +
      "total (their signed sum), so when matched is larger than the rows " +
      "returned you only saw part of them. Includes account transfers and " +
      "opening balances; use spending_summary for totals of spending.",
    input: z.object({
      ...filters,
      text: z.string().max(100).optional(),
      minAmount: z.number().optional(),
      maxAmount: z.number().optional(),
      limit,
    }),
    readOnly: true,
    run: (args) => transactionTable.findTransactions(args),
  },
  {
    name: "spending_summary",
    description:
      "Totals and counts of transactions, grouped by envelope, vendor, " +
      "account or month, optionally within a date range, account, envelope " +
      "or vendor. " +
      AMOUNTS +
      "So a total of -450.00 means $450 spent and a positive total is income " +
      "(income is in the Available to Budget envelope). Account transfers " +
      "and accounts' opening balances are left out. Sorted most spent first; " +
      "by month, oldest first. Each group has id (not for months), name, " +
      "total and count.",
    input: z.object({
      ...filters,
      groupBy: z.enum(["envelope", "vendor", "account", "month"]),
    }),
    readOnly: true,
    run: (args) => transactionTable.summarizeTransactions(args),
  },
];
