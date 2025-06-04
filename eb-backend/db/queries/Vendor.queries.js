const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

function getVendors() {
  return querySql(`SELECT * FROM vendor
                   ORDER BY vendorName;`);
}

async function createVendor(vendor, triggeringSessionID) {
  let result;
  try {
    result = await tableInsert("vendor", vendor, triggeringSessionID);
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const getDupVendor = await querySql(
        `SELECT * FROM vendor WHERE vendorName = ?;`,
        vendor.vendorName
      );

      // If the vendor exits and is deleted, update the vendor to be not deleted
      if (getDupVendor[0].vendorDeleted) {
        result = await updateVendor(
          {
            vendorID: getDupVendor[0].vendorID,
            vendorDeleted: false,
          },
          triggeringSessionID
        );
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }
  return result;
}

function updateVendor(vendor, triggeringSessionID) {
  return tableUpdate("vendor", vendor, "vendorID", triggeringSessionID);
}

async function deleteVendor(vendorID, triggeringSessionID) {
  let result;
  try {
    result = await tableDelete(
      "vendor",
      "vendorID",
      vendorID,
      triggeringSessionID
    );
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      result = await updateVendor(
        {
          vendorID,
          vendorDeleted: true,
        },
        triggeringSessionID
      );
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
