const express = require("express");
const router = express.Router();
const { reports } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const { DateTime } = require("luxon");

router.use("/reports", router);

router.get(
  "/account/activity",
  asyncHandler(async (req, res) => {
    const endDate = req.query.endDate
      ? DateTime.fromISO(req.query.endDate)
      : undefined;

    const accountActivityReport = await reports.getAccountActivityReport(
      endDate
    );

    res.send(accountActivityReport);
  })
);

router.get(
  "/account/balance",
  asyncHandler(async (req, res) => {
    const endDate = req.query.endDate
      ? DateTime.fromISO(req.query.endDate)
      : undefined;

    let accountBalanceReport;
    if (!req.query.byAccount)
      accountBalanceReport = await reports.getAccountBalanceReport(endDate);
    else
      accountBalanceReport = await reports.getAccountBalanceReportByAccount(
        endDate
      );

    res.send(accountBalanceReport);
  })
);

module.exports = router;
