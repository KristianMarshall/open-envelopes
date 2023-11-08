const ApiError = require("../../utils/ApiError");
const { querySql } = require("../db");

function getTransactions(page, take) {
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

  const query = `SELECT * FROM transaction ${limit};`;

  return querySql(query, values);
}

module.exports = {
  getTransactions,
};
