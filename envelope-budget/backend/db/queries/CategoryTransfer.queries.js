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
  catTransfer.catTranDate = catTransfer.catTranDate.split("T")[0];
  return tableInsert(tableName, catTransfer);
}

function updateCatTransfer(catTransfer) {
  catTransfer.catTranDate = catTransfer.catTranDate.split("T")[0];
  return tableUpdate(tableName, catTransfer, "catTranID");
}

function deleteCatTransfer(id) {
  return tableDelete(tableName, "catTranID", id);
}

module.exports = {
  getCatTransfers,
  createCatTransfer,
  updateCatTransfer,
  deleteCatTransfer,
};
