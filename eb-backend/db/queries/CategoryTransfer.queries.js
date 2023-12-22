const ApiError = require("../../utils/ApiError");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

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

function createCatTransfer(catTransfer) {
  return tableInsert(tableName, catTransfer);
}

function updateCatTransfer(catTransfer) {
  return tableUpdate(tableName, catTransfer, "catTranID");
}

function deleteCatTransfer(id) {
  return tableDelete(tableName, "catTranID", id);
}

function autoCatTransfer() {
  const query = `CALL autoCatTrans();`;
  return querySql(query);
}

module.exports = {
  getCatTransfers,
  createCatTransfer,
  updateCatTransfer,
  deleteCatTransfer,
  autoCatTransfer,
};
