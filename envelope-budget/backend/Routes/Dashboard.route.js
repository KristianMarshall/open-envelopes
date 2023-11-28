const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");
const { dashboard } = require("../db/queries/index.js");

router.get("/dashboard", async (req, res) => {
  let monthDelta = parseInt(req.query.monthDelta);

  const dashboardData = await dashboard.getDashboard(monthDelta || 0);

  res.send(dashboardData);
});

module.exports = router;
