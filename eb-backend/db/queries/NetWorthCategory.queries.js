const ApiError = require("../../utils/ApiError");
const { toBoolean } = require("../../utils/common");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorthCategory";

const categoryTypes = ["asset", "liability"];

function getNetWorthCategory() {
  return querySql(`
  SELECT
    netWorthCatID,
    netWorthCatName,
    netWorthCatType,
    netWorthCatHidden,
    netWorthCatDeleted
  FROM ${tableName}
  ORDER BY netWorthCatName, netWorthCatID;`);
}

/**
 * Checks the fields of a net worth category (an asset or liability item) and
 * returns only the ones the table has. A new category needs a name.
 *
 * @param {Object} category - The request body.
 * @param {boolean} isNew - Whether the category is being created.
 * @returns {Object} The validated fields.
 * @throws {ApiError} 400 when a field is invalid.
 */
function validateNetWorthCategory(category, isNew) {
  const valid = {};

  if (isNew || category.netWorthCatName !== undefined) {
    const name =
      typeof category.netWorthCatName === "string"
        ? category.netWorthCatName.trim()
        : "";
    if (name === "") throw new ApiError(400, "A name is required.");
    if (name.length > 255) throw new ApiError(400, "The name is too long.");
    valid.netWorthCatName = name;
  }

  if (category.netWorthCatType !== undefined) {
    if (!categoryTypes.includes(category.netWorthCatType))
      throw new ApiError(400, "The type must be asset or liability.");
    valid.netWorthCatType = category.netWorthCatType;
  }

  for (const field of ["netWorthCatHidden", "netWorthCatDeleted"]) {
    if (category[field] === undefined) continue;
    valid[field] = toBoolean(category[field]);
    if (valid[field] === undefined)
      throw new ApiError(400, `${field} must be true or false.`);
  }

  return valid;
}

async function createNetWorthCategory(category, triggeringSessionID) {
  return tableInsert(
    tableName,
    validateNetWorthCategory(category ?? {}, true),
    triggeringSessionID
  );
}

async function updateNetWorthCategory(category, triggeringSessionID) {
  const id = Number(category?.netWorthCatID);
  if (!Number.isInteger(id) || id < 1)
    throw new ApiError(400, "Invalid net worth category ID provided.");

  const valid = validateNetWorthCategory(category, false);
  if (Object.keys(valid).length === 0)
    throw new ApiError(400, "No net worth category fields to update.");

  const [existing] = await querySql(
    `SELECT netWorthCatID FROM ${tableName} WHERE netWorthCatID = ?;`,
    [id]
  );
  if (!existing) throw new ApiError(404, "Net worth category not found.");

  return tableUpdate(
    tableName,
    { ...valid, netWorthCatID: id },
    "netWorthCatID",
    triggeringSessionID
  );
}

async function deleteNetWorthCategory(id, triggeringSessionID) {
  const [{ entryCount }] = await querySql(
    `SELECT COUNT(*) AS entryCount FROM netWorth WHERE netWorthCatID = ?;`,
    [id]
  );

  // An item with entries is marked deleted instead, which keeps its history
  // but leaves it out of the net worth report
  if (entryCount > 0)
    return tableUpdate(
      tableName,
      { netWorthCatID: id, netWorthCatDeleted: true },
      "netWorthCatID",
      triggeringSessionID
    );

  return tableDelete(tableName, "netWorthCatID", id, triggeringSessionID);
}

module.exports = {
  getNetWorthCategory,
  createNetWorthCategory,
  updateNetWorthCategory,
  deleteNetWorthCategory,
};
