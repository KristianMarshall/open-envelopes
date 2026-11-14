// Read-only assistant tools for envelope transfers (money moved between
// envelopes, including Got Paid's).
const { catTransferTable } = require("../../db/queries");
const { z, isoDate, rowID, limit } = require("./schemas");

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
];
