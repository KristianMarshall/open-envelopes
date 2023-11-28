const express = require("express");
const router = express.Router();
const { reports } = require("../db/queries/index.js");
const { rotateArray } = require("../utils/common.js");

router.get("/reports/account", async (req, res) => {
  let monthDelta = parseInt(req.query.monthDelta);

  const [dates, accountReports, results] = await reports.getAccountsData(
    monthDelta || 0
  );

  //rotate array so that the current month is at the end
  const rotateDelta = 11 - new Date(dates[0]["@toDate"]).getUTCMonth();
  rotateArray(accountReports, rotateDelta);

  res.send({ accountReports, dates, results });
});

module.exports = router;
