const ApiError = require("../../utils/ApiError");
const { parseId, toBoolean } = require("../../utils/common");
const { sendEvent } = require("../../Routes/Events.route");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
} = require("../db");

const tableName = "netWorthCategory";

const categoryTypes = ["asset", "liability"];

/**
 * Refuses a change that would break an investment account's link (see
 * PortfolioNetWorth.queries.js), which needs an active asset: deleting the
 * item or making it a liability.
 */
async function refuseIfLinked(id) {
  const [linked] = await querySql(
    `SELECT portfolioAccountID FROM portfolioAccount
     WHERE netWorthCatID = ? AND NOT portfolioAccountDeleted;`,
    [id]
  );
  if (linked)
    throw new ApiError(
      400,
      "An investment account is linked to this item. Unlink it first."
    );
}

/** A loan is money owed, so its item stays a liability (Loan.queries.js) */
const isLoan = async (id) =>
  (await querySql("SELECT netWorthCatID FROM loan WHERE netWorthCatID = ?;", [id]))
    .length > 0;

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

/**
 * Creates a category. With a `netWorthCatID` (undo of a delete) it comes back
 * under that ID: an item only marked deleted (it has entries) is un-deleted,
 * one that is gone is inserted with it again; an ID in use is refused.
 */
async function createNetWorthCategory(category, triggeringSessionID) {
  const valid = validateNetWorthCategory(category ?? {}, true);
  if (category?.netWorthCatID === undefined)
    return tableInsert(tableName, valid, triggeringSessionID);

  const id = parseId(category.netWorthCatID);
  const [existing] = await querySql(
    `SELECT netWorthCatDeleted FROM ${tableName} WHERE netWorthCatID = ?;`,
    [id]
  );
  if (existing && !existing.netWorthCatDeleted)
    throw new ApiError(400, "An asset or liability with this ID exists.");
  if (existing) {
    const result = await updateNetWorthCategory(
      { ...valid, netWorthCatID: id, netWorthCatDeleted: false },
      triggeringSessionID
    );
    return { ...result, insertId: id };
  }
  return tableInsert(
    tableName,
    { ...valid, netWorthCatID: id },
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
  if (valid.netWorthCatType === "liability" || valid.netWorthCatDeleted)
    await refuseIfLinked(id);
  if (valid.netWorthCatType === "asset" && (await isLoan(id)))
    throw new ApiError(
      400,
      "This is set up as a loan. Remove the loan in Settings > Accounts first."
    );

  // Entries are signed by their item's type (assets are 0 or more and
  // liabilities 0 or less), so setting the type re-signs every entry, which
  // changes none when the type stays the same. The type and the entries are
  // saved together or not at all, and the type isn't compared with the old
  // one beforehand because two quick changes could then undo each other.
  if (valid.netWorthCatType !== undefined) {
    let result;
    await transactionWrapper(async (connection) => {
      await querySql(
        `UPDATE netWorth
         SET netWorthAmt = ${
           valid.netWorthCatType === "liability"
             ? "-ABS(netWorthAmt)"
             : "ABS(netWorthAmt)"
         }
         WHERE netWorthCatID = ?;`,
        [id],
        connection
      );
      result = await querySql(
        `UPDATE ${tableName} SET ? WHERE netWorthCatID = ?;`,
        [valid, id],
        connection
      );
    });

    // Announced after the commit, so that the pages that reload because of
    // it see the re-signed entries. Every event makes the other sessions
    // revalidate all of their data, entries included.
    sendEvent(
      {
        type: "update",
        table: tableName,
        data: { ...valid, netWorthCatID: id },
      },
      triggeringSessionID
    );
    return result;
  }

  return tableUpdate(
    tableName,
    { ...valid, netWorthCatID: id },
    "netWorthCatID",
    triggeringSessionID
  );
}

async function deleteNetWorthCategory(id, triggeringSessionID) {
  await refuseIfLinked(id);
  const [{ entryCount }] = await querySql(
    `SELECT COUNT(*) AS entryCount FROM netWorth WHERE netWorthCatID = ?;`,
    [id]
  );

  // An item with entries (or a loan) is marked deleted instead, which keeps
  // its history but leaves it out of the net worth report
  if (entryCount > 0 || (await isLoan(id)))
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
