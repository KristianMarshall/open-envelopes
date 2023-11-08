const express = require("express");
const router = express.Router();
const { accountTable } = require("../db/queries/index.js");

router.get("/account", async (req, res) => {
  const accounts = await accountTable.getAccounts();
  res.send(accounts);
});

module.exports = router;
