const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
  autoCatTransferSQL,
} = require("../db");

const tableName = "categoryTransfer";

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

// The transfers "Got Paid" would make (the SELECT in AutoCatTrans.sql)
async function autoCatTransfer(connection) {
  const newCatTransfers = (
    await querySql(autoCatTransferSQL, undefined, connection)
  )[2];
  return newCatTransfers;
}

/**
 * Makes the "Got Paid" transfers: one row per transfer, all in one
 * transaction, each through tableInsert so other sessions get an SSE event.
 * Returns the created rows with their catTranIDs.
 */
async function autoCatTransferInsert(triggeringSessionID) {
  const created = [];
  await transactionWrapper(async (connection) => {
    const transfers = await autoCatTransfer(connection);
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
  getCatTransfers,
  createCatTransfer,
  updateCatTransfer,
  deleteCatTransfer,
  autoCatTransfer,
  autoCatTransferInsert,
};
