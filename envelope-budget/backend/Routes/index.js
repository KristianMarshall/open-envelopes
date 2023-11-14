const transactions = require("./Transactions.route.js");
const categoryTransfer = require("./CategoryTransfer.route.js");
const categories = require("./Categories.route.js");
const dashboard = require("./Dashboard.route.js");
const accounts = require("./Accounts.route.js");
const vendors = require("./Vendors.route.js");

module.exports = {
  transactions,
  categoryTransfer,
  categories,
  dashboard,
  accounts,
  vendors,
};
