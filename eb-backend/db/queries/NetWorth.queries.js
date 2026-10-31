const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorth";

// netWorthAmt is DECIMAL(12, 2)
const maxAmount = 9999999999.99;

function getNetWorth() {
  return querySql(`SELECT * FROM ${tableName}`);
}

/**
 * Checks the fields of a net worth entry (an asset or liability item's balance
 * on a date) and returns only the ones the table has. A new entry needs a
 * date, an amount and an existing, undeleted item.
 *
 * @param {Object} entry - The request body.
 * @param {boolean} isNew - Whether the entry is being created.
 * @returns {Promise<Object>} The validated fields.
 * @throws {ApiError} 400 when a field is invalid.
 */
async function validateNetWorthEntry(entry, isNew) {
  const valid = {};

  if (isNew || entry.netWorthDate !== undefined) {
    if (
      typeof entry.netWorthDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(entry.netWorthDate) ||
      !DateTime.fromISO(entry.netWorthDate).isValid
    )
      throw new ApiError(400, "A valid date (YYYY-MM-DD) is required.");
    valid.netWorthDate = entry.netWorthDate;
  }

  if (isNew || entry.netWorthAmt !== undefined) {
    const amount =
      typeof entry.netWorthAmt === "string" && entry.netWorthAmt.trim() !== ""
        ? Number(entry.netWorthAmt)
        : entry.netWorthAmt;
    if (typeof amount !== "number" || !Number.isFinite(amount))
      throw new ApiError(400, "The amount must be a number.");
    if (Math.abs(amount) > maxAmount)
      throw new ApiError(400, "The amount is too large.");
    valid.netWorthAmt = amount;
  }

  if (entry.netWorthMemo !== undefined) {
    if (
      entry.netWorthMemo !== null &&
      (typeof entry.netWorthMemo !== "string" || entry.netWorthMemo.length > 255)
    )
      throw new ApiError(400, "The memo must be text of at most 255 characters.");
    valid.netWorthMemo = entry.netWorthMemo;
  }

  if (isNew || entry.netWorthCatID !== undefined) {
    const categoryID = Number(entry.netWorthCatID);
    const [category] = Number.isInteger(categoryID)
      ? await querySql(
          `SELECT netWorthCatID FROM netWorthCategory
           WHERE netWorthCatID = ? AND netWorthCatDeleted = 0;`,
          [categoryID]
        )
      : [];
    if (!category)
      throw new ApiError(400, "Choose an existing asset or liability.");
    valid.netWorthCatID = categoryID;
  }

  return valid;
}

async function createNetWorthTransaction(transaction, triggeringSessionID) {
  return tableInsert(
    tableName,
    await validateNetWorthEntry(transaction ?? {}, true),
    triggeringSessionID
  );
}

async function updateNetWorthTransaction(transaction, triggeringSessionID) {
  const id = Number(transaction?.netWorthID);
  if (!Number.isInteger(id) || id < 1)
    throw new ApiError(400, "Invalid net worth transaction ID provided.");

  const valid = await validateNetWorthEntry(transaction, false);
  if (Object.keys(valid).length === 0)
    throw new ApiError(400, "No net worth transaction fields to update.");

  const [existing] = await querySql(
    `SELECT netWorthID FROM ${tableName} WHERE netWorthID = ?;`,
    [id]
  );
  if (!existing) throw new ApiError(404, "Net worth transaction not found.");

  return tableUpdate(
    tableName,
    { ...valid, netWorthID: id },
    "netWorthID",
    triggeringSessionID
  );
}

function deleteNetWorthTransaction(id, triggeringSessionID) {
  return tableDelete(tableName, "netWorthID", id, triggeringSessionID);
}

module.exports = {
  getNetWorth,
  createNetWorthTransaction,
  updateNetWorthTransaction,
  deleteNetWorthTransaction,
};
