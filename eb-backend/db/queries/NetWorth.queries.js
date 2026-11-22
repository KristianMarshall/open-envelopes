const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorth";

// netWorthAmt is DECIMAL(12, 2)
const maxAmount = 9999999999.99;

// Entries written by a linked investment account (portfolioAccountID set,
// see PortfolioNetWorth.queries.js) change only through the Portfolio
const PORTFOLIO_ENTRY_MESSAGE = "Portfolio entries are read-only.";

function getNetWorth() {
  return querySql(`SELECT * FROM ${tableName}`);
}

/**
 * Gives an amount the sign its item's type requires: an asset's balance is 0
 * or more and a liability's is 0 or less, whichever sign was entered. Zero is
 * never negative.
 *
 * @param {number} amount - The amount, of either sign.
 * @param {"asset"|"liability"} type - The type of the item it belongs to.
 * @returns {number} The signed amount.
 */
function signAmount(amount, type) {
  const magnitude = Math.abs(amount);
  return type === "liability" && magnitude !== 0 ? -magnitude : magnitude;
}

/**
 * Checks the fields of a net worth entry (an asset or liability item's balance
 * on a date) and returns only the ones the table has. A new entry needs a
 * date, an amount and an existing, undeleted item.
 *
 * The amount is returned as entered; the caller signs it with `signAmount`
 * once it knows the item's type.
 *
 * @param {Object} entry - The request body.
 * @param {boolean} isNew - Whether the entry is being created.
 * @returns {Promise<{valid: Object, categoryType: ("asset"|"liability"|undefined)}>}
 *   The validated fields, and the type of the item the entry names (undefined
 *   when it doesn't name one).
 * @throws {ApiError} 400 when a field is invalid.
 */
async function validateNetWorthEntry(entry, isNew) {
  const valid = {};
  let categoryType;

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
          `SELECT netWorthCatID, netWorthCatType FROM netWorthCategory
           WHERE netWorthCatID = ? AND netWorthCatDeleted = 0;`,
          [categoryID]
        )
      : [];
    if (!category)
      throw new ApiError(400, "Choose an existing asset or liability.");
    valid.netWorthCatID = categoryID;
    categoryType = category.netWorthCatType;
  }

  return { valid, categoryType };
}

async function createNetWorthTransaction(transaction, triggeringSessionID) {
  const { valid, categoryType } = await validateNetWorthEntry(
    transaction ?? {},
    true
  );
  valid.netWorthAmt = signAmount(valid.netWorthAmt, categoryType);

  // An entry can be created with its old ID, to bring back one that was
  // deleted (undo of a delete, redo of an add)
  if (
    transaction.netWorthID !== undefined &&
    transaction.netWorthID !== null
  ) {
    const id = Number(transaction.netWorthID);
    if (!Number.isInteger(id) || id < 1)
      throw new ApiError(400, "Invalid net worth transaction ID provided.");
    const [taken] = await querySql(
      `SELECT netWorthID FROM ${tableName} WHERE netWorthID = ?;`,
      [id]
    );
    if (taken)
      throw new ApiError(400, "A net worth transaction with this ID exists.");
    valid.netWorthID = id;
  }

  return tableInsert(tableName, valid, triggeringSessionID);
}

async function updateNetWorthTransaction(transaction, triggeringSessionID) {
  const id = Number(transaction?.netWorthID);
  if (!Number.isInteger(id) || id < 1)
    throw new ApiError(400, "Invalid net worth transaction ID provided.");

  const { valid, categoryType } = await validateNetWorthEntry(
    transaction,
    false
  );
  if (Object.keys(valid).length === 0)
    throw new ApiError(400, "No net worth transaction fields to update.");

  const [existing] = await querySql(
    `SELECT nw.netWorthAmt, nw.portfolioAccountID, nwC.netWorthCatType
     FROM ${tableName} nw
       JOIN netWorthCategory nwC
       ON nwC.netWorthCatID = nw.netWorthCatID
     WHERE nw.netWorthID = ?;`,
    [id]
  );
  if (!existing) throw new ApiError(404, "Net worth transaction not found.");
  if (existing.portfolioAccountID != null)
    throw new ApiError(400, PORTFOLIO_ENTRY_MESSAGE);

  // The sign follows the item's type, so a change to the amount is signed for
  // the item the entry is in (or is moving to), and moving an entry to an item
  // of the other type re-signs its stored amount
  if (valid.netWorthAmt !== undefined || valid.netWorthCatID !== undefined)
    valid.netWorthAmt = signAmount(
      valid.netWorthAmt ?? existing.netWorthAmt,
      categoryType ?? existing.netWorthCatType
    );

  return tableUpdate(
    tableName,
    { ...valid, netWorthID: id },
    "netWorthID",
    triggeringSessionID
  );
}

async function deleteNetWorthTransaction(id, triggeringSessionID) {
  const [entry] = await querySql(
    `SELECT portfolioAccountID FROM ${tableName} WHERE netWorthID = ?;`,
    [id]
  );
  if (entry?.portfolioAccountID != null)
    throw new ApiError(400, PORTFOLIO_ENTRY_MESSAGE);
  return tableDelete(tableName, "netWorthID", id, triggeringSessionID);
}

module.exports = {
  getNetWorth,
  createNetWorthTransaction,
  updateNetWorthTransaction,
  deleteNetWorthTransaction,
};
