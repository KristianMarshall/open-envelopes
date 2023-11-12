const transactionTable = require("./Transaction.queries.js");
const categoryTable = require("./Category.queries.js");
const accountTable = require("./Account.queries.js");
const vendorTable = require("./Vendor.queries.js");
const dashboard = require("./Dashboard.queries.js");

module.exports = {
  transactionTable,
  categoryTable,
  accountTable,
  vendorTable,
  dashboard,
};
