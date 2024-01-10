const express = require("express");
const router = express.Router();
const { dashboard } = require("../db/queries");
const { asyncHandler } = require("../Middleware");

router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    let monthDelta = parseInt(req.query.monthDelta);

    const dashboardData = await dashboard.getDashboard(monthDelta || 0);

    res.send(dashboardData);
  })
);

module.exports = router;
