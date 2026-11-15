// Assistant tools for vendors (payees): a list, and changes that need approval.
const { vendorTable } = require("../../db/queries");
const { z, rowID, summary } = require("./schemas");
const { recorded } = require("./recorded");

module.exports = [
  {
    name: "list_vendors",
    description:
      "All vendors (the shops and payees on transactions) with their IDs, " +
      "sorted by name. Use the vendorID to filter find_transactions.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await vendorTable.getVendors())
        .filter((vendor) => !vendor.vendorDeleted)
        .map(({ vendorID, vendorName }) => ({ vendorID, vendorName })),
  },
  {
    name: "create_vendor",
    description:
      "Adds a vendor (a shop or payee). A vendor with the same name that " +
      "was deleted comes back. Returns the new vendorID.",
    input: z.object({ summary, vendorName: z.string().max(255) }),
    readOnly: false,
    run: recorded(
      "vendor",
      "create",
      (_args, result) => result.vendorID,
      async ({ vendorName }, ctx) => {
        const result = await vendorTable.createVendor(
          vendorTable.vendorFromBody({ vendorName }, true),
          ctx.sourceID
        );
        return { vendorID: result.insertId };
      }
    ),
  },
  {
    name: "rename_vendor",
    description: "Renames a vendor. vendorID comes from list_vendors.",
    input: z.object({
      summary,
      vendorID: rowID("vendorID"),
      vendorName: z.string().max(255),
    }),
    readOnly: false,
    run: recorded(
      "vendor",
      "update",
      (args) => args.vendorID,
      async ({ vendorID, vendorName }, ctx) => {
        await vendorTable.updateVendor(
          vendorTable.vendorFromBody({ vendorID, vendorName }, false),
          ctx.sourceID
        );
        return { vendorID };
      }
    ),
  },
  {
    name: "delete_vendor",
    description:
      "Deletes a vendor. Transactions that used it keep their history " +
      "(the vendor is only hidden). vendorID comes from list_vendors.",
    input: z.object({ summary, vendorID: rowID("vendorID") }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "vendor",
      "delete",
      (args) => args.vendorID,
      async ({ vendorID }, ctx) => {
        await vendorTable.deleteVendor(vendorID, ctx.sourceID);
        return { deleted: true };
      }
    ),
  },
];
