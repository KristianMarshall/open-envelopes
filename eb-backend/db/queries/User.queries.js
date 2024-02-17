const { querySql } = require("../db");

function getUser(id) {
  const query = `SELECT * FROM user WHERE userID = ?;`;
  return querySql(query, [id]);
}

module.exports = {
  getUser,
};
