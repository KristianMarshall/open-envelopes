const express = require("express");
const router = express.Router();
const { dashboard } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const { DateTime } = require("luxon");

router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const endDate = req.query.endDate
      ? DateTime.fromISO(req.query.endDate)
      : undefined;

    const dashboardData = await dashboard.getDashboard(endDate);

    res.send(dashboardData);
  })
);

module.exports = router;
