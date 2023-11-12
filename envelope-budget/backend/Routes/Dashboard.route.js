const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");
const { dashboard } = require("../db/queries/index.js");

router.get("/dashboard", async (req, res) => {
  const dashboardData = await dashboard.getDashboard(req.query.month);
  res.send(dashboardData);
});

module.exports = router;
