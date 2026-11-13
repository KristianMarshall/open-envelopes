const ApiError = require("../../utils/ApiError");
const { parseId, parseISODate } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  tableDeleteMany,
  transactionWrapper,
  autoCatTransferSQL,
} = require("../db");
const {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  nullable,
  integer,
} = require("../../utils/pickColumns");

const tableName = "categoryTransfer";

// What a client may set (see pickColumns); anything else in a body is dropped
const columns = {
  catTranID: id,
  catTranDate: date,
  catTranAmt: amount(8),
  fromCategoryID: id,
  toCategoryID: id,
  catTranMemo: nullable(text(255)),
  // Which paycheque of the month a Got Paid transfer belongs to; sent back
  // when an undo re-creates one
  catTranAutoTran: nullable(integer(0, 127)),
  catTranExtra: flag,
};

/**
 * Reads a transfer from a request body. A new one needs its date, amount and
 * both envelopes, and may carry its old catTranID (undoing a delete); an
 * update needs its catTranID.
 */
const catTransferFromBody = (body, isNew) =>
  pickColumns(body, columns, {
    required: isNew
      ? ["catTranDate", "catTranAmt", "fromCategoryID", "toCategoryID"]
      : ["catTranID"],
  });

function getCatTransfers(page, take) {
  let values;
  let limit = "";
  if (page !== undefined || take !== undefined) {
    if (!isNaN(page) && !isNaN(take)) {
      limit = "LIMIT ?, ?";
      values = [page * take, take];
    } else {
      throw new ApiError(400, "Invalid page or take value.");
    }
  }

  const query = `SELECT * FROM ${tableName} 
                ORDER BY catTranDate DESC, catTranID DESC
                ${limit};`;

  return querySql(query, values);
}

function createCatTransfer(catTransfer, triggeringSessionID) {
  return tableInsert(tableName, catTransfer, triggeringSessionID);
}

function updateCatTransfer(catTransfer, triggeringSessionID) {
  parseId(catTransfer?.catTranID, "Invalid Category Transfer ID provided.");
  return tableUpdate(tableName, catTransfer, "catTranID", triggeringSessionID);
}

function deleteCatTransfer(id, triggeringSessionID) {
  return tableDelete(tableName, "catTranID", id, triggeringSessionID);
}

/**
 * Deletes several transfers in one database transaction: all or nothing (400
 * if one doesn't exist).
 *
 * @param {number[]} ids - Validated IDs (see parseIdList)
 * @param {string} triggeringSessionID
 */
function deleteCatTransfers(ids, triggeringSessionID) {
  return tableDeleteMany(
    tableName,
    "catTranID",
    ids,
    triggeringSessionID,
    "Category Transfer not found."
  );
}

// The transfers "Got Paid" would make (the SELECT in AutoCatTrans.sql).
// `date` is the user's local date (yyyy-MM-dd): the transfers' date and the
// month they budget for.
async function autoCatTransfer(date, connection) {
  const today = parseISODate(date, "Invalid or missing date, use yyyy-MM-dd.");
  const newCatTransfers = (
    await querySql(autoCatTransferSQL, [today], connection)
  )[5];
  return newCatTransfers;
}

/**
 * Makes the "Got Paid" transfers: one row per transfer, all in one
 * transaction, each through tableInsert so other sessions get an SSE event.
 * Returns the created rows with their catTranIDs.
 */
async function autoCatTransferInsert(date, triggeringSessionID) {
  const created = [];
  await transactionWrapper(async (connection) => {
    const transfers = await autoCatTransfer(date, connection);
    for (const transfer of transfers) {
      const data = { ...transfer };
      const result = await tableInsert(
        tableName,
        data,
        triggeringSessionID,
        connection
      );
      created.push({ ...data, catTranID: result.insertId });
    }
  });
  return created;
}

module.exports = {
  catTransferFromBody,
  deleteCatTransfers,
  getCatTransfers,
  createCatTransfer,
  updateCatTransfer,
  deleteCatTransfer,
  autoCatTransfer,
  autoCatTransferInsert,
};
