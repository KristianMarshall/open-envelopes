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

    const filterCategories = req.query.filterCategories;

    const accountActivityReport =
      await reports.getAccountActivityReportByAccount(
        endDate,
        filterCategories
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

    const accountBalanceReport = await reports.getAccountBalanceReportByAccount(
      endDate
    );

    res.send(accountBalanceReport);
  })
);

module.exports = router;
