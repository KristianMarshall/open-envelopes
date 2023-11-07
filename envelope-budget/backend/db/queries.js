const db = require("./db.js");

function getTransactions() {
  return db("transaction").select();
}

function getCategories() {
  return db("category").select();
}

module.exports = {
  getTransactions,
  getCategories,
};
