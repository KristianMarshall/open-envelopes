const transactions = require("./Transactions.route.js");
const categories = require("./Categories.route.js");
const dashboard = require("./Dashboard.route.js");
const accounts = require("./Accounts.route.js");
const vendors = require("./Vendors.route.js");

module.exports = {
  transactions,
  categories,
  dashboard,
  accounts,
  vendors,
};
