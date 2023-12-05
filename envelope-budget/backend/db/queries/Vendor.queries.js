const { querySql, tableInsert } = require("../db");

function getVendors() {
  return querySql(`SELECT * FROM vendor
                   ORDER BY vendorName;`);
}

function createVendor(vendor) {
  return tableInsert("vendor", vendor);
}

module.exports = {
  getVendors,
  createVendor,
};
