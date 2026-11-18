const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");
const { pickColumns, id, text } = require("../../utils/pickColumns");

// What a client may set (see pickColumns); anything else in a body is
// dropped. vendorDeleted is the server's (see createVendor, deleteVendor).
const columns = {
  vendorID: id,
  vendorName: text(255, { allowEmpty: false }),
};

/** Reads a vendor from a request body: a new one needs a name, an update its vendorID. */
const vendorFromBody = (body, isNew) =>
  pickColumns(body, columns, {
    required: isNew ? ["vendorName"] : ["vendorID"],
  });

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

/**
 * Gives each name its vendor's ID, case-insensitively: an existing vendor
 * is used (one that was only marked deleted is brought back), a missing one
 * is created. Runs on the caller's transaction connection.
 *
 * @param {string[]} names
 * @returns {Promise<{ ids: Map<string, number>, newVendors: string[] }>}
 *   `ids` is keyed by the lower-cased name; `newVendors` holds the names
 *   created or brought back, as they were written first.
 */
async function vendorIDsByName(names, triggeringSessionID, connection) {
  const ids = new Map();
  const newVendors = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (ids.has(key)) continue;
    const [existing] = await querySql(
      `SELECT vendorID, vendorDeleted FROM vendor WHERE LOWER(vendorName) = ?;`,
      [key],
      connection
    );
    if (existing) {
      ids.set(key, existing.vendorID);
      if (!existing.vendorDeleted) continue;
      await tableUpdate(
        "vendor",
        { vendorID: existing.vendorID, vendorDeleted: false },
        "vendorID",
        triggeringSessionID,
        connection
      );
    } else {
      const { insertId } = await tableInsert(
        "vendor",
        vendorFromBody({ vendorName: name }, true),
        triggeringSessionID,
        connection
      );
      ids.set(key, insertId);
    }
    newVendors.push(name);
  }
  return { ids, newVendors };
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
  vendorFromBody,
  getVendors,
  createVendor,
  vendorIDsByName,
  updateVendor,
  deleteVendor,
};
