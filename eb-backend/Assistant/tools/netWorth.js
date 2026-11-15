// Assistant tools for the Net Worth page's own data: its items (assets and
// liabilities) and their dated entries. Lookups, and changes that need
// approval. The report itself is net_worth (reports.js).
const { netWorthTable, netWorthCategoryTable } = require("../../db/queries");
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
];
