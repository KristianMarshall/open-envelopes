const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

function getVendors() {
  return querySql(`SELECT * FROM vendor
                   ORDER BY vendorName;`);
}

async function createVendor(vendor) {
  let result;
  try {
    result = await tableInsert("vendor", vendor);
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const getDupVendor = await querySql(
        `SELECT * FROM vendor WHERE vendorName = ?;`,
        vendor.vendorName
      );

      // If the vendor exits and is deleted, update the vendor to be not deleted
      if (getDupVendor[0].vendorDeleted) {
        result = await updateVendor({
          vendorID: getDupVendor[0].vendorID,
          vendorDeleted: false,
        });
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }
  return result;
}

function updateVendor(vendor) {
  return tableUpdate("vendor", vendor, "vendorID");
}

async function deleteVendor(vendorID) {
  let result;
  try {
    result = await tableDelete("vendor", "vendorID", vendorID);
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      result = await updateVendor({
        vendorID,
        vendorDeleted: true,
      });
    } else {
      throw error;
    }
  }
  return result;
}

module.exports = {
  getVendors,
  createVendor,
  updateVendor,
  deleteVendor,
};
