// Assistant tools for envelope transfers (money moved between envelopes,
// including Got Paid's): a list, and changes that need approval.
const { catTransferTable } = require("../../db/queries");
const { z, isoDate, rowID, limit, summary, assertDeleted } = require("./schemas");
const ApiError = require("../../utils/ApiError");
const { recorded } = require("./recorded");

// The tool's friendly argument names as the table's columns
const toBody = (args) => ({
  catTranID: args.catTranID,
  catTranDate: args.date,
  catTranAmt: args.amount,
  fromCategoryID: args.fromCategoryID,
  toCategoryID: args.toCategoryID,
  catTranMemo: args.memo,
  catTranExtra: args.extra,
});

// Got Paid's date: the one given (not after today) or today
const paidDate = (date, ctx) => {
  if (date !== undefined && date > ctx.today)
    throw new ApiError(400, "date can't be after today.");
  return date ?? ctx.today;
};

module.exports = [
  {
    name: "list_envelope_transfers",
    description:
      "Envelope transfers (money moved from one envelope to another), " +
      "newest first. amount is dollars moved, from fromEnvelope into " +
      "toEnvelope; extra: true marks a one-off move that doesn't count " +
      "toward the monthly budget. categoryID matches transfers into or out " +
      "of that envelope. Returns rows (at most limit), matched (all matches) " +
      "and total (their summed amounts).",
    input: z.object({
      from: isoDate("from").optional().describe("First day, yyyy-MM-dd."),
      to: isoDate("to").optional().describe("Last day, yyyy-MM-dd."),
      categoryID: rowID("categoryID").optional().describe("An envelope's ID."),
      limit,
    }),
    readOnly: true,
    run: (args) => catTransferTable.findCatTransfers(args),
  },
  {
    name: "create_envelope_transfer",
    description:
      "Moves money (dollars, a positive amount) from one envelope to " +
      "another. Envelope IDs come from list_envelopes. extra: true marks a " +
      "one-off move that doesn't count toward the monthly budget (Got Paid " +
      "ignores it). Returns the new catTranID.",
    input: z.object({
      summary,
      date: isoDate("date"),
      amount: z.number(),
      fromCategoryID: rowID("fromCategoryID"),
      toCategoryID: rowID("toCategoryID"),
      memo: z.string().max(255).optional(),
      extra: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "categoryTransfer",
      "create",
      (_args, result) => result.catTranID,
      async (args, ctx) => {
        const result = await catTransferTable.createCatTransfer(
          catTransferTable.catTransferFromBody(toBody(args), true),
          ctx.sourceID
        );
        return { catTranID: result.insertId };
      }
    ),
  },
  {
    name: "update_envelope_transfer",
    description:
      "Changes an envelope transfer. Send only what changes; memo set to " +
      "null clears it. catTranID comes from list_envelope_transfers.",
    input: z.object({
      summary,
      catTranID: rowID("catTranID"),
      date: isoDate("date").optional(),
      amount: z.number().optional(),
      fromCategoryID: rowID("fromCategoryID").optional(),
      toCategoryID: rowID("toCategoryID").optional(),
      memo: z.string().max(255).nullable().optional(),
      extra: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "categoryTransfer",
      "update",
      (args) => args.catTranID,
      async (args, ctx) => {
        await catTransferTable.updateCatTransfer(
          catTransferTable.catTransferFromBody(toBody(args), false),
          ctx.sourceID
        );
        return { catTranID: args.catTranID };
      }
    ),
  },
  {
    name: "delete_envelope_transfer",
    description:
      "Deletes an envelope transfer. catTranID comes from " +
      "list_envelope_transfers.",
    input: z.object({ summary, catTranID: rowID("catTranID") }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "categoryTransfer",
      "delete",
      (args) => args.catTranID,
      async ({ catTranID }, ctx) =>
        assertDeleted(
          await catTransferTable.deleteCatTransfer(catTranID, ctx.sourceID),
          "Envelope transfer"
        )
    ),
  },
  {
    name: "got_paid",
    description:
      "Runs Got Paid (for today, or for date): moves money from Available to Budget into " +
      "each envelope that is short of its monthly budget (see " +
      "got_paid_preview for what it will do). Only when the user says they " +
      "got paid. date (yyyy-MM-dd, default today, not after today) is the " +
      "transfers' date and the month they budget for. Returns the " +
      "transfers made.",
    input: z.object({
      summary,
      date: isoDate("date").optional(),
    }),
    readOnly: false,
    run: recorded(
      "categoryTransfer",
      "create",
      (_args, result) => result.transfers.map((transfer) => transfer.catTranID),
      async (args, ctx) => ({
        transfers: (
          await catTransferTable.autoCatTransferInsert(
            paidDate(args.date, ctx),
            ctx.sourceID
          )
        ).map(({ catTranID, toCategoryID, catTranAmt }) => ({
          catTranID,
          toCategoryID,
          amount: catTranAmt,
        })),
      })
    ),
  },
];
