const { querySql } = require("../db");

function getVendors() {
  return querySql(`SELECT * FROM vendor;`);
}

module.exports = {
  getVendors,
};
