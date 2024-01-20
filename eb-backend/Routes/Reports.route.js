const express = require("express");
const router = express.Router();
const { reports } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const { DateTime } = require("luxon");

router.get(
  "/reports/account",
  asyncHandler(async (req, res) => {
    let monthDelta = parseInt(req.query.monthDelta);

    const accountActivityReport = await reports.getAccountActivityReport(
      monthDelta || 0
    );

    //TODO: temporary fix to show data in the table right now
    let paddedAccountActivityReport = [];
    let aaRIndex = accountActivityReport.length - 1;
    paddedAccountActivityReport.push(accountActivityReport[aaRIndex--]);

    for (let i = 1; i < 12; i++) {
      let currentDate = DateTime.fromFormat(
        accountActivityReport[aaRIndex].date,
        "yyyy-M-d"
      );
      let previousDate = DateTime.fromFormat(
        accountActivityReport[aaRIndex + 1].date,
        "yyyy-M-d"
      );

      if (currentDate.equals(previousDate.minus({ month: 1 })))
        paddedAccountActivityReport.push(accountActivityReport[aaRIndex]);
      else
        paddedAccountActivityReport.push({
          date: previousDate.minus({ month: 1 }).toISODate(),
          expenses: 0,
          income: 0,
        });

      aaRIndex--;
      if (aaRIndex < 0) break;
    }

    res.send({
      accountActivityReport: paddedAccountActivityReport,
    });
  })
);

module.exports = router;
