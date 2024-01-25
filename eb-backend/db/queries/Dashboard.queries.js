const { DateTime } = require("luxon");
const { querySql } = require("../db");

function getDashboard(endDate = DateTime.now()) {
  return querySql(`call getDashboardTable(?);`, [
    endDate.endOf("month").toFormat("yyyy-MM-dd"),
  ]);
}

module.exports = {
  getDashboard,
};
