// Read-only assistant tools for vendors (payees).
const { vendorTable } = require("../../db/queries");
const { z } = require("./schemas");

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
];
