const { querySql } = require("../db");

function getDashboard(monthDelta = 0) {
  //0 is current month and each positive integer is another month in the past
  return querySql(
    `call getDashboardTable(CURDATE() - interval ? month);`,
    monthDelta
  );
}

module.exports = {
  getDashboard,
};
