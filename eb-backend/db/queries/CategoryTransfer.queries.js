const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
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

async function autoCatTransfer() {
  const newCatTransfers = (await querySql(autoCatTransferSQL))[2];
  return newCatTransfers;
}

async function autoCatTransferInsert() {
  const insertCatTransfers = autoCatTransferSQL.replace("--", ""); //removed the comment on the insert statement
  const newCatTransfers = (await querySql(insertCatTransfers))[2];
  return newCatTransfers;
}

module.exports = {
  getCatTransfers,
  createCatTransfer,
  updateCatTransfer,
  deleteCatTransfer,
  autoCatTransfer,
  autoCatTransferInsert,
};
