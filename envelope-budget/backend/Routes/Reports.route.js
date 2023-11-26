const express = require("express");
const router = express.Router();
const { reports } = require("../db/queries/index.js");
const { rotateArray } = require("../utils/common.js");

router.get("/reports/account", async (req, res) => {
  const [dates, accountReports, results] = await reports.getAccountsData(
    req.query.monthDelta
  );

  //rotate array so that the current month is at the end
  const monthDelta = 11 - new Date(dates[0]["@toDate"]).getUTCMonth();
  rotateArray(accountReports, monthDelta);

  res.send({ accountReports, dates, results });
});

module.exports = router;
