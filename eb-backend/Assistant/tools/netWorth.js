// Assistant tools for the Net Worth page's own data: its items (assets and
// liabilities), their dated entries and the loans among them (docs/code/
// loans.md). Lookups, and changes that need approval. The report itself is net_worth (reports.js).
const {
  loanTable,
  netWorthTable,
  netWorthCategoryTable,
} = require("../../db/queries");
const { loanOwed } = require("../../utils/loan");
const { z, isoDate, rowID, summary, assertDeleted } = require("./schemas");
const { recorded } = require("./recorded");

const SIGN =
  "Enter the amount as a positive number; the item's type decides the sign " +
  "(a liability is stored as money owed, negative). ";

// The tool's friendly argument names as the table's columns (the queries
// validate them)
const entryBody = (args) => ({
  netWorthID: args.netWorthID,
  netWorthDate: args.date,
  netWorthAmt: args.amount,
  netWorthCatID: args.netWorthCatID,
  netWorthMemo: args.memo,
});

// A loan's terms as arguments, and as the table's columns
const LOAN_TERMS = {
  kind: z
    .enum(["fixedMortgage", "variableMortgage", "other"])
    .describe("other: a car, student or other loan, or a line of credit."),
  ratePercent: z.number().min(0).max(100).describe("A year, e.g. 4.79."),
  payment: z
    .number()
    .positive()
    .describe("Each payment, without property tax or insurance."),
  paymentsPerYear: z
    .union([z.literal(12), z.literal(24), z.literal(26), z.literal(52)])
    .describe("12 monthly, 24 twice a month, 26 every 2 weeks, 52 weekly."),
  paymentDate: isoDate("paymentDate").describe(
    "The date of any one payment, such as the next; the others follow from it."
  ),
};
const loanBody = (args) => ({
  netWorthCatID: args.netWorthCatID,
  loanKind: args.kind,
  loanRate: args.ratePercent,
  loanPayment: args.payment,
  loanFrequency: args.paymentsPerYear,
  loanPayday: args.paymentDate,
});

module.exports = [
  {
    name: "list_net_worth_items",
    description:
      "The Net Worth items (hand-entered assets and liabilities such as a " +
      "house or a loan) with their IDs and type. Deleted ones are left out.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await netWorthCategoryTable.getNetWorthCategory())
        .filter((item) => !item.netWorthCatDeleted)
        .map((item) => ({
          netWorthCatID: item.netWorthCatID,
          name: item.netWorthCatName,
          type: item.netWorthCatType,
          hidden: Boolean(item.netWorthCatHidden),
        })),
  },
  {
    name: "list_net_worth_entries",
    description:
      "The dated balances entered for Net Worth items, newest first (at " +
      "most the latest 100), in dollars (liabilities negative). netWorthID " +
      "is what update and delete take.",
    input: z.object({ netWorthCatID: rowID("netWorthCatID").optional() }),
    readOnly: true,
    run: async ({ netWorthCatID }) =>
      (await netWorthTable.getNetWorth())
        .filter((entry) => !netWorthCatID || entry.netWorthCatID === netWorthCatID)
        .sort(
          (a, b) =>
            String(b.netWorthDate).localeCompare(String(a.netWorthDate)) ||
            b.netWorthID - a.netWorthID
        )
        .slice(0, 100)
        .map((entry) => ({
          netWorthID: entry.netWorthID,
          date: entry.netWorthDate,
          amount: entry.netWorthAmt,
          netWorthCatID: entry.netWorthCatID,
          memo: entry.netWorthMemo,
        })),
  },
  {
    name: "create_net_worth_entry",
    description:
      "Records an item's balance on a date. " +
      SIGN +
      "netWorthCatID comes from list_net_worth_items. Returns the new " +
      "netWorthID.",
    input: z.object({
      summary,
      date: isoDate("date"),
      amount: z.number(),
      netWorthCatID: rowID("netWorthCatID"),
      memo: z.string().max(255).optional(),
    }),
    readOnly: false,
    run: recorded(
      "netWorth",
      "create",
      (_args, result) => result.netWorthID,
      async (args, ctx) => {
        const result = await netWorthTable.createNetWorthTransaction(
          entryBody(args),
          ctx.sourceID
        );
        return { netWorthID: result.insertId };
      }
    ),
  },
  {
    name: "update_net_worth_entry",
    description:
      "Changes a Net Worth entry. Send only what changes; memo set to null " +
      "clears it. " +
      SIGN +
      "netWorthID comes from list_net_worth_entries.",
    input: z.object({
      summary,
      netWorthID: rowID("netWorthID"),
      date: isoDate("date").optional(),
      amount: z.number().optional(),
      netWorthCatID: rowID("netWorthCatID").optional(),
      memo: z.string().max(255).nullable().optional(),
    }),
    readOnly: false,
    run: recorded(
      "netWorth",
      "update",
      (args) => args.netWorthID,
      async (args, ctx) => {
        await netWorthTable.updateNetWorthTransaction(
          entryBody(args),
          ctx.sourceID
        );
        return { netWorthID: args.netWorthID };
      }
    ),
  },
  {
    name: "delete_net_worth_entry",
    description:
      "Deletes a Net Worth entry. netWorthID comes from " +
      "list_net_worth_entries.",
    input: z.object({ summary, netWorthID: rowID("netWorthID") }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "netWorth",
      "delete",
      (args) => args.netWorthID,
      async ({ netWorthID }, ctx) =>
        assertDeleted(
          await netWorthTable.deleteNetWorthTransaction(netWorthID, ctx.sourceID),
          "Net worth entry"
        )
    ),
  },
  {
    name: "create_net_worth_item",
    description:
      "Adds a Net Worth item: an asset (money you own) or a liability (money " +
      "you owe). Returns the new netWorthCatID.",
    input: z.object({
      summary,
      netWorthCatName: z.string().max(255),
      netWorthCatType: z.enum(["asset", "liability"]),
      netWorthCatHidden: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "netWorthCategory",
      "create",
      (_args, result) => result.netWorthCatID,
      async (item, ctx) => {
        const result = await netWorthCategoryTable.createNetWorthCategory(
          item,
          ctx.sourceID
        );
        return { netWorthCatID: result.insertId };
      }
    ),
  },
  {
    name: "update_net_worth_item",
    description:
      "Changes a Net Worth item: rename it, hide it or change its type " +
      "(which re-signs its entries). Send only what changes. netWorthCatID " +
      "comes from list_net_worth_items.",
    input: z.object({
      summary,
      netWorthCatID: rowID("netWorthCatID"),
      netWorthCatName: z.string().max(255).optional(),
      netWorthCatType: z.enum(["asset", "liability"]).optional(),
      netWorthCatHidden: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "netWorthCategory",
      "update",
      (args) => args.netWorthCatID,
      async (item, ctx) => {
        await netWorthCategoryTable.updateNetWorthCategory(item, ctx.sourceID);
        return { netWorthCatID: item.netWorthCatID };
      }
    ),
  },
  {
    name: "delete_net_worth_item",
    description:
      "Deletes a Net Worth item. One with entries is only marked deleted " +
      "(its history stays but leaves the report). netWorthCatID comes from " +
      "list_net_worth_items.",
    input: z.object({ summary, netWorthCatID: rowID("netWorthCatID") }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "netWorthCategory",
      "delete",
      (args) => args.netWorthCatID,
      async ({ netWorthCatID }, ctx) =>
        assertDeleted(
          await netWorthCategoryTable.deleteNetWorthCategory(
            netWorthCatID,
            ctx.sourceID
          ),
          "Net worth item"
        )
    ),
  },
  {
    name: "list_loans",
    description:
      "The loans: Net Worth liabilities whose balance the app works out from " +
      "the latest entry, one payment at a time. With their terms, what is " +
      "owed today (positive) and when it was last checked: the date of that " +
      "entry, null when there is none.",
    input: z.object({}),
    readOnly: true,
    run: async (_args, { today }) => {
      const [loans, allEntries] = await Promise.all([
        loanTable.getLoans(),
        netWorthTable.getNetWorth(),
      ]);
      return loans.map((loan) => {
        const entries = allEntries
          .filter(
            (entry) =>
              entry.netWorthCatID === loan.netWorthCatID &&
              entry.netWorthDate <= today
          )
          .sort(
            (a, b) =>
              a.netWorthDate.localeCompare(b.netWorthDate) ||
              a.netWorthID - b.netWorthID
          );
        return {
          netWorthCatID: loan.netWorthCatID,
          name: loan.netWorthCatName,
          kind: loan.loanKind,
          ratePercent: loan.loanRate,
          payment: loan.loanPayment,
          paymentsPerYear: loan.loanFrequency,
          paymentDate: loan.loanPayday,
          owedToday: loanOwed(loan, entries, today),
          checked: entries.at(-1)?.netWorthDate ?? null,
        };
      });
    },
  },
  {
    name: "set_up_loan",
    description:
      "Makes a Net Worth liability a loan, so the app works its balance out " +
      "from its latest entry. It needs the liability (list_net_worth_items, " +
      "or create_net_worth_item first) and an entry with what is owed " +
      "(create_net_worth_entry). To check a loan's balance later, add an " +
      "entry with what the lender says.",
    input: z.object({
      summary,
      netWorthCatID: rowID("netWorthCatID"),
      ...LOAN_TERMS,
    }),
    readOnly: false,
    run: recorded(
      "loan",
      "create",
      (args) => args.netWorthCatID,
      async (args, ctx) => {
        await loanTable.createLoan(loanBody(args), ctx.sourceID);
        return { netWorthCatID: args.netWorthCatID };
      }
    ),
  },
  {
    name: "update_loan",
    description:
      "Changes a loan's terms. Send only what changes. It also changes the " +
      "past balances the app worked out since each entry, so after a renewal " +
      "or a new rate add an entry with what is owed on that day too. " +
      "netWorthCatID comes from list_loans.",
    input: z.object({
      summary,
      netWorthCatID: rowID("netWorthCatID"),
      ...z.object(LOAN_TERMS).partial().shape,
    }),
    readOnly: false,
    run: recorded(
      "loan",
      "update",
      (args) => args.netWorthCatID,
      async (args, ctx) => {
        await loanTable.updateLoan(loanBody(args), ctx.sourceID);
        return { netWorthCatID: args.netWorthCatID };
      }
    ),
  },
  {
    name: "remove_loan",
    description:
      "Stops working out a loan's balance. The liability and its entries " +
      "stay, at the latest entry's amount. netWorthCatID comes from " +
      "list_loans.",
    input: z.object({ summary, netWorthCatID: rowID("netWorthCatID") }),
    readOnly: false,
    run: recorded(
      "loan",
      "delete",
      (args) => args.netWorthCatID,
      async ({ netWorthCatID }, ctx) =>
        assertDeleted(
          await loanTable.deleteLoan(netWorthCatID, ctx.sourceID),
          "Loan"
        )
    ),
  },
];
