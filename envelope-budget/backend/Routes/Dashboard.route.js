const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");

router.get("/dashboard", async (req, res) => {
  const month = req.query.month || new Date().getMonth();
  const dashboardData = await queries.getDashboardTableData(month);
  res.send(dashboardData);
});

module.exports = router;
