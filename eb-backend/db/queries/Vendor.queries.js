const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

function getVendors() {
  return querySql(`SELECT * FROM vendor
                   ORDER BY vendorName;`);
}

/**
 * Creates a vendor. A given vendorID re-creates a deleted vendor under its old
 * ID (undoing a delete), so transactions that reference it stay valid.
 */
async function createVendor(vendor, triggeringSessionID) {
  if (vendor.vendorID !== undefined) {
    if (!Number.isInteger(vendor.vendorID) || vendor.vendorID <= 0)
      throw new ApiError(400, "vendorID must be a positive integer.");
    const [existing] = await querySql(
      `SELECT vendorDeleted FROM vendor WHERE vendorID = ?;`,
      [vendor.vendorID]
    );
    if (existing && !existing.vendorDeleted)
      throw new ApiError(400, "A vendor with this ID exists.");
    // A vendor that was only marked deleted (transactions use it) comes back
    if (existing) {
      const result = await updateVendor(
        {
          vendorID: vendor.vendorID,
          vendorName: vendor.vendorName,
          vendorDeleted: false,
        },
        triggeringSessionID
      );
      return { ...result, insertId: vendor.vendorID };
    }
  }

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
      if (getDupVendor[0]?.vendorDeleted) {
        result = await updateVendor(
          {
            vendorID: getDupVendor[0].vendorID,
            vendorDeleted: false,
          },
          triggeringSessionID
        );
        // Tell the caller which vendor the name now belongs to
        result = { ...result, insertId: getDupVendor[0].vendorID };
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
  parseId(vendor?.vendorID, "Invalid vendor ID provided.");
  return tableUpdate("vendor", vendor, "vendorID", triggeringSessionID);
}

async function deleteVendor(id, triggeringSessionID) {
  const vendorID = parseId(id, "Invalid vendor ID provided.");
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
