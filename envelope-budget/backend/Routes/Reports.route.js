const express = require("express");
const router = express.Router();
const { reports } = require("../db/queries/index.js");

router.get("/reports/account", async (req, res) => {
  const accountsReport = await reports.getAccountsData();
  res.send(accountsReport);
});

module.exports = router;
